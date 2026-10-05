/// <reference lib="webworker" />

/**
 * TypeScript reference source for /public/sw.js.
 * Mirrors src/lib/pwa/sw-rules.ts strictly so admin/auth/cron/chat/preview
 * requests are NEVER cached under any circumstance.
 */

export const SW_CACHE_VERSION = 'ag-pwa-v1';
export const CACHE_NAMES = {
  shell: `${SW_CACHE_VERSION}-shell`,
  static: `${SW_CACHE_VERSION}-static`,
  images: `${SW_CACHE_VERSION}-images`,
  api: `${SW_CACHE_VERSION}-api`,
  pages: `${SW_CACHE_VERSION}-pages`,
} as const;

export const PRECACHE_URLS = [
  '/offline',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
] as const;

export const SW_MESSAGE_TYPES = {
  SKIP_WAITING: 'SKIP_WAITING',
  CLEAR_CACHES: 'CLEAR_CACHES',
  FLUSH_OFFLINE_QUEUE: 'FLUSH_OFFLINE_QUEUE',
} as const;
