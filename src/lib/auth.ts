import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import {
  AUTH_COOKIE_NAME,
  LOGIN_MAX_ATTEMPTS,
  LOGIN_WINDOW_SECONDS,
} from '@/constants/routes';
import { AppError } from '@/lib/errors';
import { getRedis } from '@/lib/redis';
import { extractClientIp, hashIdentifier } from '@/lib/rateLimit';
import {
  signAdminToken,
  verifyAdminToken,
  attachSessionCookie,
  clearSessionCookie,
  verifyCsrfOrigin,
  resolveSessionMaxAge,
} from '@/lib/auth-edge';
import type { AdminSessionPayload } from '@/types/auth';

export {
  signAdminToken,
  verifyAdminToken,
  attachSessionCookie,
  clearSessionCookie,
  verifyCsrfOrigin,
  resolveSessionMaxAge,
};

const BCRYPT_ROUNDS = 12;

// Valid pre-computed bcrypt hash used when email does not match so timing stays constant.
const DUMMY_BCRYPT_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKcEeO9aM2nY.3U5rO2J7dE9F6vH8kL1mN0p2';

/**
 * Hashes a plaintext password with bcrypt (cost 12).
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

/**
 * Constant-time string comparison using SHA-256 digests so lengths never leak.
 */
export function constantTimeCompare(left: string, right: string): boolean {
  const leftDigest = crypto.createHash('sha256').update(left).digest();
  const rightDigest = crypto.createHash('sha256').update(right).digest();
  return crypto.timingSafeEqual(leftDigest, rightDigest);
}

/**
 * Constant-time email + bcrypt password verification.
 * Always executes bcrypt.compare (against dummy hash on email mismatch) to prevent timing oracle leaks.
 */
export async function verifyAdminCredentials(
  candidateEmail: string,
  expectedEmail: string,
  candidatePassword: string,
  expectedPasswordHash: string,
): Promise<boolean> {
  const emailMatches = constantTimeCompare(
    candidateEmail.trim().toLowerCase(),
    expectedEmail.trim().toLowerCase(),
  );
  const hashToCompare = emailMatches && expectedPasswordHash ? expectedPasswordHash : DUMMY_BCRYPT_HASH;
  const passwordMatches = await verifyPassword(candidatePassword, hashToCompare);
  return emailMatches && passwordMatches;
}

/**
 * Constant-time bcrypt password verification.
 */
export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  if (!plainPassword || !hash) return false;
  return bcrypt.compare(plainPassword, hash);
}

/**
 * Generates a new Base32 TOTP secret and otpauth:// provisioning URI for authenticator apps.
 */
export function createTotpSetup(email: string): { secret: string; otpauthUrl: string } {
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(email, 'Abhishek Garg Portfolio', secret);
  return { secret, otpauthUrl };
}

/**
 * Verifies a 6-digit TOTP code against a decrypted Base32 secret.
 */
export function verifyTotpCode(code: string, secret: string): boolean {
  if (!/^\d{6}$/.test(code) || !secret) return false;
  try {
    return authenticator.check(code, secret);
  } catch {
    return false;
  }
}

export interface LockoutCheckStatus {
  locked: boolean;
  attempts: number;
  retryAfterSeconds: number;
}

/**
 * Formats a remaining lockout duration into human-readable minutes/seconds (e.g. "14m 20s").
 */
export function formatLockoutRemaining(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

/**
 * Checks whether an IP + email combination is currently locked out from admin login.
 */
export async function checkLoginLockout(req: NextRequest, email: string): Promise<LockoutCheckStatus> {
  const redis = getRedis();
  const ip = extractClientIp(req);
  const key = CACHE_KEYS.loginRateLimit(hashIdentifier(`${ip}:${email.toLowerCase()}`));
  const attempts = Number((await redis.get<number | string>(key)) ?? 0);

  if (attempts >= LOGIN_MAX_ATTEMPTS) {
    const ttl = await redis.ttl(key);
    const retryAfterSeconds = ttl > 0 ? ttl : LOGIN_WINDOW_SECONDS;
    return {
      locked: true,
      attempts,
      retryAfterSeconds,
    };
  }

  return {
    locked: false,
    attempts,
    retryAfterSeconds: 0,
  };
}

/**
 * Throws a structured 429 AppError if the caller is currently locked out.
 */
export async function assertNotLockedOut(req: NextRequest, email: string): Promise<void> {
  const status = await checkLoginLockout(req, email);
  if (status.locked) {
    throw new AppError(
      ERROR_CODES.RATE_LIMITED,
      `Too many failed sign-in attempts. Try again in ${formatLockoutRemaining(status.retryAfterSeconds)}.`,
      429,
      { retryAfterSeconds: status.retryAfterSeconds },
    );
  }
}

/**
 * Increments the failed login attempt counter (5 attempts per 15-minute window)
 * and returns remaining attempts plus lockout TTL.
 */
export async function recordFailedLoginAttempt(
  req: NextRequest,
  email: string,
): Promise<{ attempts: number; remainingAttempts: number; retryAfterSeconds: number }> {
  const redis = getRedis();
  const ip = extractClientIp(req);
  const key = CACHE_KEYS.loginRateLimit(hashIdentifier(`${ip}:${email.toLowerCase()}`));
  const attempts = await redis.incr(key);
  if (attempts === 1) {
    await redis.expire(key, LOGIN_WINDOW_SECONDS);
  }
  const ttl = await redis.ttl(key);
  const retryAfterSeconds = ttl > 0 ? ttl : LOGIN_WINDOW_SECONDS;
  const remainingAttempts = Math.max(0, LOGIN_MAX_ATTEMPTS - attempts);
  return { attempts, remainingAttempts, retryAfterSeconds };
}

/**
 * Clears failed login attempts upon successful authentication.
 */
export async function clearFailedLoginAttempts(req: NextRequest, email: string): Promise<void> {
  const redis = getRedis();
  const ip = extractClientIp(req);
  const key = CACHE_KEYS.loginRateLimit(hashIdentifier(`${ip}:${email.toLowerCase()}`));
  await redis.del(key);
}

/**
 * Reads and verifies the current admin session from either NextRequest cookie or Authorization Bearer header.
 */
export async function getAdminSessionFromRequest(
  req: NextRequest,
): Promise<AdminSessionPayload | null> {
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (cookieToken) {
    return verifyAdminToken(cookieToken);
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return verifyAdminToken(bearer);
    }
  }

  return null;
}

/**
 * Reads the current admin session inside Server Components or Server Actions.
 */
export async function getServerAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

/**
 * Returns configured admin email & password hash from env (never hardcoded).
 */
export function getConfiguredAdminCredentials(): {
  email: string | undefined;
  passwordHash: string | undefined;
} {
  const env = getEnv();
  return {
    email: env.ADMIN_EMAIL?.toLowerCase(),
    passwordHash: env.ADMIN_PASSWORD_HASH,
  };
}
