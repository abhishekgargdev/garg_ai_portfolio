import { SignJWT, jwtVerify } from 'jose';
import type { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
} from '@/constants/routes';
import type { AdminSessionPayload } from '@/types/auth';

const globalForJwt = globalThis as unknown as { __agEphemeralJwtSecret?: Uint8Array };

/**
 * Resolves JWT signing key bytes from server environment.
 * In non-production environments without JWT_SECRET set, uses a per-process WebCrypto random key
 * rather than a hardcoded static string.
 */
export function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length >= 16) {
    return new TextEncoder().encode(secret.trim());
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to at least 16 characters in production');
  }

  if (!globalForJwt.__agEphemeralJwtSecret) {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    globalForJwt.__agEphemeralJwtSecret = bytes;
  }

  return globalForJwt.__agEphemeralJwtSecret;
}

/**
 * Resolves session lifetime in seconds: 30 days when Remember Me is enabled, 7 days otherwise.
 */
export function resolveSessionMaxAge(rememberMe?: boolean): number {
  return rememberMe ? SESSION_REMEMBER_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
}

/**
 * Signs an admin HS256 JWT valid for 7 days (default) or 30 days (Remember Me).
 * Safe for both Edge and Node runtimes.
 */
export async function signAdminToken(
  payload: Omit<AdminSessionPayload, 'iat' | 'exp'>,
): Promise<string> {
  const maxAgeSeconds = resolveSessionMaxAge(payload.rememberMe);
  return new SignJWT({
    sub: payload.sub,
    email: payload.email,
    role: payload.role,
    rememberMe: Boolean(payload.rememberMe),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getJwtSecretBytes());
}

/**
 * Verifies an admin session JWT and returns its payload or null if invalid/expired.
 */
export async function verifyAdminToken(token: string): Promise<AdminSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    if (
      payload.role !== 'admin' ||
      typeof payload.email !== 'string' ||
      typeof payload.sub !== 'string'
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      role: 'admin',
      rememberMe: Boolean(payload.rememberMe),
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

function getCookieSecurityFlags(): { sameSite: 'strict' | 'lax' | 'none'; secure: boolean } {
  const sameSiteEnv = (process.env.COOKIE_SAME_SITE || 'strict').toLowerCase();
  const sameSite: 'strict' | 'lax' | 'none' =
    sameSiteEnv === 'none' ? 'none' : sameSiteEnv === 'lax' ? 'lax' : 'strict';
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  return { sameSite, secure };
}

/**
 * Attaches the httpOnly, secure, sameSite=strict (configurable) admin session cookie.
 */
export function attachSessionCookie(
  res: NextResponse,
  token: string,
  options?: { rememberMe?: boolean },
): void {
  const { sameSite, secure } = getCookieSecurityFlags();
  const maxAge = resolveSessionMaxAge(options?.rememberMe);

  res.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge,
  });
}

/**
 * Clears the admin session cookie with matching security attributes.
 */
export function clearSessionCookie(res: NextResponse): void {
  const { sameSite, secure } = getCookieSecurityFlags();
  res.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: 0,
  });
}

/**
 * Validates Origin / Host header on state-changing auth & admin requests for CSRF defense-in-depth.
 */
export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');

  if (!origin) {
    return req.headers.get('x-requested-with') === 'XMLHttpRequest';
  }

  if (!host) {
    return false;
  }

  try {
    const originHost = new URL(origin).host;
    return originHost.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
