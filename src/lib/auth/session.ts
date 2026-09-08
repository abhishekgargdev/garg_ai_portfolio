import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { getEnv } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import {
  AUTH_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
} from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { getRedis } from '@/lib/redis';
import { SettingsModel } from '@/models/settings.model';
import type { AdminSessionPayload } from '@/types/auth';
import type { ActiveAdminSessionDto } from '@/types/system';

let inMemorySessionVersion = 1;
const inMemoryActiveSessions = new Map<string, Omit<ActiveAdminSessionDto, 'current'>>();

function getSecretKey(): Uint8Array {
  const { JWT_SECRET, ADMIN_PASSWORD, NODE_ENV } = getEnv();
  const raw =
    JWT_SECRET ||
    (NODE_ENV === 'production'
      ? ''
      : crypto
          .createHash('sha256')
          .update(`dev-session:${ADMIN_PASSWORD || 'local-admin'}`)
          .digest('hex'));
  if (!raw) {
    throw new Error('JWT_SECRET must be set in production');
  }
  return new TextEncoder().encode(raw);
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Returns the active global admin sessionVersion (cached in Redis, backed by Settings).
 * Rotating this integer immediately invalidates all previously issued admin JWTs.
 */
export async function getCurrentSessionVersion(): Promise<number> {
  const redis = getRedis();
  try {
    const cached = await redis.get<number | string>(CACHE_KEYS.adminSessionVersion());
    if (cached !== null && cached !== undefined) {
      const parsed = Number(cached);
      if (Number.isFinite(parsed) && parsed >= 1) {
        return parsed;
      }
    }
  } catch {
    // Fall through to DB / in-memory
  }

  if (isDatabaseConfigured()) {
    try {
      await connectDB();
      const doc = await SettingsModel.findOne({ singletonKey: 'global' })
        .select('sessionVersion')
        .lean<{ sessionVersion?: number }>();
      const version = Math.max(1, Number(doc?.sessionVersion ?? 1));
      await redis.set(CACHE_KEYS.adminSessionVersion(), version, { ex: 300 });
      inMemorySessionVersion = version;
      return version;
    } catch {
      return inMemorySessionVersion;
    }
  }

  return inMemorySessionVersion;
}

/**
 * Increments global sessionVersion and clears tracked active sessions ("Log out everywhere").
 */
export async function rotateAdminSessionVersion(): Promise<number> {
  const current = await getCurrentSessionVersion();
  const nextVersion = current + 1;
  inMemorySessionVersion = nextVersion;
  inMemoryActiveSessions.clear();

  if (isDatabaseConfigured()) {
    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { sessionVersion: nextVersion } },
      { upsert: true },
    );
  }

  const redis = getRedis();
  await Promise.all([
    redis.set(CACHE_KEYS.adminSessionVersion(), nextVersion, { ex: 60 * 60 * 24 }),
    redis.del(CACHE_KEYS.adminActiveSessions()),
  ]);
  return nextVersion;
}

/**
 * Records or updates an active admin session entry for the Settings -> Active Sessions list.
 */
export async function trackActiveAdminSession(entry: Omit<ActiveAdminSessionDto, 'current'>): Promise<void> {
  inMemoryActiveSessions.set(entry.sessionId, entry);
  try {
    const redis = getRedis();
    const existing =
      (await redis.get<Array<Omit<ActiveAdminSessionDto, 'current'>>>(
        CACHE_KEYS.adminActiveSessions(),
      )) ?? [];
    const now = Date.now();
    const filtered = existing
      .filter((s) => s.sessionId !== entry.sessionId && Date.parse(s.expiresAt) > now)
      .slice(0, 19);
    filtered.unshift(entry);
    await redis.set(CACHE_KEYS.adminActiveSessions(), filtered, { ex: 60 * 60 * 24 * 30 });
  } catch {
    // Keep in-memory copy
  }
}

/**
 * Lists currently tracked active admin sessions, flagging which one belongs to the caller.
 */
export async function listActiveAdminSessions(
  currentSessionId?: string,
): Promise<ActiveAdminSessionDto[]> {
  let sessions: Array<Omit<ActiveAdminSessionDto, 'current'>> = [];
  try {
    const redis = getRedis();
    const stored = await redis.get<Array<Omit<ActiveAdminSessionDto, 'current'>>>(
      CACHE_KEYS.adminActiveSessions(),
    );
    if (Array.isArray(stored) && stored.length > 0) {
      sessions = stored;
    }
  } catch {
    // Fallback to in-memory
  }

  if (sessions.length === 0 && inMemoryActiveSessions.size > 0) {
    sessions = Array.from(inMemoryActiveSessions.values());
  }

  const now = Date.now();
  return sessions
    .filter((s) => Date.parse(s.expiresAt) > now)
    .map((s) => ({
      ...s,
      current: Boolean(currentSessionId && s.sessionId === currentSessionId),
    }));
}

/**
 * Verifies admin email + password against server environment credentials.
 */
export function verifyAdminCredentials(email: string, password: string): boolean {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, NODE_ENV } = getEnv();
  const expectedEmail = (ADMIN_EMAIL || 'abhishekgarg959@gmail.com').trim().toLowerCase();
  if (email.trim().toLowerCase() !== expectedEmail) {
    return false;
  }

  if (!ADMIN_PASSWORD) {
    return NODE_ENV !== 'production' && password.trim().length >= 4;
  }

  return timingSafeStringEqual(password, ADMIN_PASSWORD);
}

export async function signAdminSessionToken(
  email: string,
  rememberMe = false,
  options?: { sessionDurationDays?: number; ipHash?: string; userAgent?: string },
): Promise<{ token: string; maxAge: number; sessionId: string; sessionVersion: number }> {
  const configuredDays = options?.sessionDurationDays;
  const baseMaxAge =
    typeof configuredDays === 'number' && configuredDays >= 1
      ? configuredDays * 24 * 60 * 60
      : SESSION_MAX_AGE_SECONDS;
  const maxAge = rememberMe
    ? Math.max(baseMaxAge, SESSION_REMEMBER_MAX_AGE_SECONDS)
    : baseMaxAge;
  const sessionVersion = await getCurrentSessionVersion();
  const sessionId = crypto.randomBytes(10).toString('hex');

  const token = await new SignJWT({
    email: email.trim().toLowerCase(),
    role: 'admin',
    rememberMe,
    sv: sessionVersion,
    sid: sessionId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(email.trim().toLowerCase())
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(getSecretKey());

  const nowIso = new Date().toISOString();
  await trackActiveAdminSession({
    sessionId,
    email: email.trim().toLowerCase(),
    ipHash: options?.ipHash ?? 'unknown',
    userAgent: (options?.userAgent ?? 'Browser session').slice(0, 180),
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: new Date(Date.now() + maxAge * 1000).toISOString(),
  });

  return { token, maxAge, sessionId, sessionVersion };
}

export async function verifyAdminSessionToken(
  token: string | undefined,
): Promise<AdminSessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.role !== 'admin' || typeof payload.email !== 'string') {
      return null;
    }

    const tokenVersion = typeof payload.sv === 'number' ? payload.sv : 1;
    const currentVersion = await getCurrentSessionVersion();
    if (tokenVersion < currentVersion) {
      return null;
    }

    return {
      sub: String(payload.sub ?? payload.email),
      email: payload.email,
      role: 'admin',
      rememberMe: Boolean(payload.rememberMe),
      sv: tokenVersion,
      sid: typeof payload.sid === 'string' ? payload.sid : undefined,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}

export function buildSessionCookieOptions(maxAge: number) {
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}
