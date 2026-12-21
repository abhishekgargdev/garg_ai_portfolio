/**
 * Pure, deterministic Service Worker caching rules.
 * Kept in a standalone TypeScript module so unit tests can strictly verify
 * that sensitive/authenticated/admin routes are NEVER cached.
 */

export type SwCacheStrategy =
  | 'bypass'
  | 'cache-first-static'
  | 'cache-first-image'
  | 'network-first-api'
  | 'network-first-page';

export const SW_NEVER_CACHE_PREFIXES = [
  '/admin',
  '/api/admin',
  '/api/auth',
  '/api/cron',
  '/api/public/chat',
  '/api/public/resume/download',
  '/preview',
] as const;

export interface SwClassifyInput {
  url: string;
  origin: string;
  method: string;
  hasAuthorizationHeader?: boolean;
  destination?: string;
  mode?: string;
}

/**
 * Returns true if the request MUST NEVER be cached by the Service Worker.
 */
export function isStrictlyUncacheableRequest(input: SwClassifyInput): boolean {
  if (input.method.toUpperCase() !== 'GET') return true;
  if (input.hasAuthorizationHeader) return true;

  let parsed: URL;
  try {
    parsed = new URL(input.url, input.origin);
  } catch {
    return true;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return true;
  }

  const pathname = parsed.pathname;

  // Never cache any sensitive/admin/auth/cron/chat/preview path
  for (const prefix of SW_NEVER_CACHE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return true;
    }
  }

  // Never cache the service worker itself
  if (pathname === '/sw.js') {
    return true;
  }

  return false;
}

/**
 * Classifies a fetch request into its exact Service Worker caching strategy.
 */
export function classifySwRequest(input: SwClassifyInput): SwCacheStrategy {
  if (isStrictlyUncacheableRequest(input)) {
    return 'bypass';
  }

  const parsed = new URL(input.url, input.origin);
  const sameOrigin = parsed.origin === input.origin;
  const pathname = parsed.pathname;

  // Cross-origin: only allow read-only image caching for known media hosts
  if (!sameOrigin) {
    if (
      input.destination === 'image' &&
      (parsed.hostname === 'res.cloudinary.com' ||
        parsed.hostname === 'picsum.photos' ||
        parsed.hostname === 'images.unsplash.com')
    ) {
      return 'cache-first-image';
    }
    return 'bypass';
  }

  if (pathname.startsWith('/_next/static/') || pathname.startsWith('/icons/')) {
    return 'cache-first-static';
  }

  if (
    input.destination === 'image' ||
    pathname.startsWith('/screenshots/') ||
    /\.(png|jpg|jpeg|webp|gif|svg|ico|woff2?)$/i.test(pathname)
  ) {
    return 'cache-first-image';
  }

  if (pathname.startsWith('/api/public/')) {
    return 'network-first-api';
  }

  if (pathname.startsWith('/api/')) {
    return 'bypass';
  }

  if (input.mode === 'navigate' || input.destination === 'document') {
    return 'network-first-page';
  }

  return 'bypass';
}
