/* eslint-disable no-restricted-globals */
/**
 * Production Service Worker for Abhishek Garg Portfolio (Public + Admin Push).
 *
 * STRICT SECURITY INVARIANT:
 * NEVER cache /admin, /api/admin, /api/auth, /api/cron, /api/public/chat,
 * /preview, any Authorization-header request, or any non-GET request.
 */

const SW_VERSION = 'ag-pwa-v2';
const SHELL_CACHE = `${SW_VERSION}-shell`;
const STATIC_CACHE = `${SW_VERSION}-static`;
const IMAGE_CACHE = `${SW_VERSION}-images`;
const API_CACHE = `${SW_VERSION}-api`;
const PAGE_CACHE = `${SW_VERSION}-pages`;
const ALL_ACTIVE_CACHES = [SHELL_CACHE, STATIC_CACHE, IMAGE_CACHE, API_CACHE, PAGE_CACHE];

const PRECACHE_ASSETS = [
  '/offline',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const NEVER_CACHE_PREFIXES = [
  '/admin',
  '/api/admin',
  '/api/auth',
  '/api/cron',
  '/api/public/chat',
  '/api/public/resume/download',
  '/preview',
];

const MAX_IMAGE_ENTRIES = 80;
const MAX_API_ENTRIES = 40;
const MAX_PAGE_ENTRIES = 30;
const PAGE_NETWORK_TIMEOUT_MS = 3000;

function isStrictlyUncacheable(request) {
  if (!request || request.method !== 'GET') return true;
  if (request.headers && request.headers.has('authorization')) return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  const pathname = url.pathname;
  if (pathname === '/sw.js') return true;

  for (const prefix of NEVER_CACHE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return true;
    }
  }
  return false;
}

function classifyRequest(request) {
  if (isStrictlyUncacheable(request)) return 'bypass';

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const pathname = url.pathname;

  if (!sameOrigin) {
    if (
      request.destination === 'image' &&
      (url.hostname === 'res.cloudinary.com' ||
        url.hostname === 'picsum.photos' ||
        url.hostname === 'images.unsplash.com')
    ) {
      return 'cache-first-image';
    }
    return 'bypass';
  }

  if (pathname.startsWith('/_next/static/') || pathname.startsWith('/icons/')) {
    return 'cache-first-static';
  }

  if (
    request.destination === 'image' ||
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

  if (request.mode === 'navigate' || request.destination === 'document') {
    return 'network-first-page';
  }

  return 'bypass';
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const toDelete = keys.slice(0, keys.length - maxEntries);
      await Promise.all(toDelete.map((k) => cache.delete(k)));
    }
  } catch {
    // Best-effort cleanup
  }
}

async function fetchWithTimeout(request, timeoutMs, extraInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...(extraInit || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ALL_ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => undefined),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const strategy = classifyRequest(event.request);
  if (strategy === 'bypass') {
    return; // Native browser network fetch (zero caching)
  }

  if (strategy === 'cache-first-static') {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response && response.ok && response.type === 'basic') {
          cache.put(event.request, response.clone()).catch(() => undefined);
        }
        return response;
      }),
    );
    return;
  }

  if (strategy === 'cache-first-image') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        // Never cache opaque responses because cross-origin 400/404/5xx errors appear opaque
        // and would permanently poison IMAGE_CACHE.
        if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
          cache.put(event.request, response.clone()).catch(() => undefined);
          trimCache(IMAGE_CACHE, MAX_IMAGE_ENTRIES);
        }
        return response;
      }),
    );
    return;
  }

  if (strategy === 'network-first-api') {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const response = await fetchWithTimeout(event.request, 4000, { cache: 'no-store' });
          if (response && response.ok && response.type === 'basic') {
            cache.put(event.request, response.clone()).catch(() => undefined);
            trimCache(API_CACHE, MAX_API_ENTRIES);
          }
          return response;
        } catch {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({
              success: false,
              data: null,
              error: { code: 'OFFLINE', message: 'Offline and no cached data available.' },
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }),
    );
    return;
  }

  if (strategy === 'network-first-page') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGE_CACHE);
        try {
          const response = await fetchWithTimeout(event.request, PAGE_NETWORK_TIMEOUT_MS, {
            cache: 'no-store',
          });
          if (response && response.ok && response.type === 'basic') {
            cache.put(event.request, response.clone()).catch(() => undefined);
            trimCache(PAGE_CACHE, MAX_PAGE_ENTRIES);
          }
          return response;
        } catch {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          const offlineFallback = await caches.match('/offline');
          if (offlineFallback) return offlineFallback;
          return new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
  }
});

// Background Sync notification to open clients to flush queued contact messages
self.addEventListener('sync', (event) => {
  if (event.tag === 'contact-queue-sync') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'FLUSH_OFFLINE_QUEUE' });
        }
      }),
    );
  }
});

// Admin Web Push handler (Module D) — privacy-safe generic notification payloads only
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Admin Notification',
    body: 'Open your Admin Console to review the latest update.',
    url: '/admin',
    tag: 'ag-admin-notification',
    badgeCount: null,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 160);
    }
  }

  const targetUrl =
    typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/admin';

  event.waitUntil(
    (async () => {
      if (
        typeof payload.badgeCount === 'number' &&
        self.navigator &&
        typeof self.navigator.setAppBadge === 'function'
      ) {
        try {
          if (payload.badgeCount > 0) {
            await self.navigator.setAppBadge(payload.badgeCount);
          } else if (typeof self.navigator.clearAppBadge === 'function') {
            await self.navigator.clearAppBadge();
          }
        } catch {
          // Badge API unsupported on this platform
        }
      }

      await self.registration.showNotification(payload.title || 'Admin Notification', {
        body: payload.body || '',
        icon: '/icons/admin-192.png',
        badge: '/icons/favicon-32x32.png',
        tag: payload.tag || 'ag-admin-notification',
        renotify: false,
        data: { url: targetUrl },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath =
    (event.notification &&
      event.notification.data &&
      typeof event.notification.data.url === 'string' &&
      event.notification.data.url.startsWith('/') &&
      event.notification.data.url) ||
    '/admin';

  const absoluteTarget = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(absoluteTarget).catch(() => undefined);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absoluteTarget);
      }
      return undefined;
    }),
  );
});
