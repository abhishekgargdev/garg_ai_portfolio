import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import {
  CHAT_VISITOR_COOKIE_MAX_AGE_SECONDS,
  CHAT_VISITOR_COOKIE_NAME,
} from '@/constants/chatbot';
import { getClientIp } from '@/lib/api';
import { AppError } from '@/lib/errors';
import type { ChatVisitorMeta } from '@/services/chat.service';

const VISITOR_ID_REGEX = /^vis_[a-f0-9]{24,64}$/;

/**
 * Reads the HttpOnly random visitorId cookie if valid, or generates a fresh one.
 */
export function resolveChatVisitorCookie(req: NextRequest): {
  visitorId: string;
  isNew: boolean;
} {
  const raw = req.cookies.get(CHAT_VISITOR_COOKIE_NAME)?.value ?? '';
  if (VISITOR_ID_REGEX.test(raw)) {
    return { visitorId: raw, isNew: false };
  }
  return {
    visitorId: `vis_${crypto.randomBytes(16).toString('hex')}`,
    isNew: true,
  };
}

/**
 * Requires an existing valid HttpOnly visitorId cookie (returns null if absent/invalid).
 */
export function readExistingChatVisitorId(req: NextRequest): string | null {
  const raw = req.cookies.get(CHAT_VISITOR_COOKIE_NAME)?.value ?? '';
  return VISITOR_ID_REGEX.test(raw) ? raw : null;
}

/**
 * Attaches the HttpOnly visitorId cookie with iframe-compatible attributes when served over HTTPS.
 */
export function attachChatVisitorCookie(
  req: NextRequest,
  res: NextResponse,
  visitorId: string,
): void {
  const proto = req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '');
  const isHttps = proto === 'https';

  const parts = [
    `${CHAT_VISITOR_COOKIE_NAME}=${visitorId}`,
    'Path=/',
    `Max-Age=${CHAT_VISITOR_COOKIE_MAX_AGE_SECONDS}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  res.headers.append('Set-Cookie', parts.join('; '));
}

/**
 * Verifies same-origin header alignment on cookie-authenticated mutations to prevent cross-site abuse.
 */
export function assertSameOriginIfPresent(req: NextRequest): void {
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!host) return;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      throw AppError.forbidden('Cross-origin request rejected.');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw AppError.forbidden('Invalid request origin.');
  }
}

export function extractChatVisitorMeta(req: NextRequest, visitorId: string): ChatVisitorMeta {
  const countryHeader =
    req.headers.get('x-vercel-ip-country') ??
    req.headers.get('cf-ipcountry') ??
    req.headers.get('x-country-code') ??
    'XX';

  return {
    visitorId,
    clientIp: getClientIp(req),
    userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    countryCode: countryHeader.trim().toUpperCase().slice(0, 8) || 'XX',
  };
}
