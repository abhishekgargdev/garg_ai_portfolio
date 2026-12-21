import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifySwRequest, isStrictlyUncacheableRequest } from '@/lib/pwa/sw-rules';
import { isWithinQuietHours, sanitizePushPayload } from '@/services/push.service';

const ORIGIN = 'https://abhishekgarg.dev';

describe('PWA Service Worker Caching Rules (Strict Admin/Auth No-Cache)', () => {
  it('ALWAYS bypasses /admin, /api/admin, /api/auth, /api/cron, /api/public/chat, /preview, Authorization headers, and non-GET', () => {
    const forbiddenCases = [
      { url: `${ORIGIN}/admin`, method: 'GET', mode: 'navigate' },
      { url: `${ORIGIN}/admin/settings`, method: 'GET', mode: 'navigate' },
      { url: `${ORIGIN}/admin/queries/123`, method: 'GET', mode: 'navigate' },
      { url: `${ORIGIN}/api/admin/queries`, method: 'GET' },
      { url: `${ORIGIN}/api/admin/push`, method: 'GET' },
      { url: `${ORIGIN}/api/auth/login`, method: 'GET' },
      { url: `${ORIGIN}/api/cron/daily`, method: 'GET' },
      { url: `${ORIGIN}/api/public/chat/session`, method: 'GET' },
      { url: `${ORIGIN}/api/public/chat/history?conversationId=1`, method: 'GET' },
      { url: `${ORIGIN}/api/public/resume/download?format=pdf`, method: 'GET' },
      { url: `${ORIGIN}/preview/hero?token=secret`, method: 'GET', mode: 'navigate' },
      { url: `${ORIGIN}/sw.js`, method: 'GET' },
      { url: `${ORIGIN}/api/public/profile`, method: 'GET', hasAuthorizationHeader: true },
      { url: `${ORIGIN}/api/public/contact`, method: 'POST' },
      { url: `${ORIGIN}/api/public/track`, method: 'POST' },
      { url: `${ORIGIN}/projects`, method: 'DELETE' },
    ];

    for (const c of forbiddenCases) {
      assert.equal(
        isStrictlyUncacheableRequest({ origin: ORIGIN, ...c }),
        true,
        `Expected uncacheable for ${c.method} ${c.url}`,
      );
      assert.equal(
        classifySwRequest({ origin: ORIGIN, ...c }),
        'bypass',
        `Expected bypass strategy for ${c.method} ${c.url}`,
      );
    }
  });

  it('assigns exact cache strategies to safe public static, image, API, and document routes', () => {
    assert.equal(
      classifySwRequest({
        origin: ORIGIN,
        url: `${ORIGIN}/_next/static/chunks/main.js`,
        method: 'GET',
      }),
      'cache-first-static',
    );
    assert.equal(
      classifySwRequest({
        origin: ORIGIN,
        url: `${ORIGIN}/icons/icon-192.png`,
        method: 'GET',
      }),
      'cache-first-static',
    );
    assert.equal(
      classifySwRequest({
        origin: ORIGIN,
        url: 'https://res.cloudinary.com/demo/image/upload/sample.webp',
        method: 'GET',
        destination: 'image',
      }),
      'cache-first-image',
    );
    assert.equal(
      classifySwRequest({
        origin: ORIGIN,
        url: `${ORIGIN}/api/public/profile`,
        method: 'GET',
      }),
      'network-first-api',
    );
    assert.equal(
      classifySwRequest({
        origin: ORIGIN,
        url: `${ORIGIN}/projects`,
        method: 'GET',
        mode: 'navigate',
      }),
      'network-first-page',
    );
  });
});

describe('Admin Web Push Payload Sanitizer & Quiet Hours', () => {
  it('redacts emails and secret tokens and enforces /admin URL routing', () => {
    const sanitized = sanitizePushPayload({
      title: 'Inquiry from jane.doe@example.com',
      body: 'Token Bearer eyJhbGciOiJIUzI1NiJ9.abc.def and key AIzaSyD123456789012345678901234',
      url: 'https://evil.example.com/phish',
      badgeCount: -5,
    });

    assert.equal(sanitized.title.includes('@'), false);
    assert.equal(sanitized.body.includes('Bearer'), false);
    assert.equal(sanitized.body.includes('AIza'), false);
    assert.equal(sanitized.url, '/admin');
    assert.equal(sanitized.badgeCount, 0);
  });

  it('evaluates overnight and daytime quiet hours accurately in target timezone', () => {
    // 2026-06-15T18:00:00Z = 23:30 IST (Asia/Kolkata, UTC+5:30)
    const lateNightUtc = new Date('2026-06-15T18:00:00Z');
    // 2026-06-15T06:00:00Z = 11:30 IST
    const middayUtc = new Date('2026-06-15T06:00:00Z');

    const overnight = { enabled: true, startHour: 22, endHour: 8, timezone: 'Asia/Kolkata' };
    assert.equal(isWithinQuietHours(overnight, lateNightUtc), true);
    assert.equal(isWithinQuietHours(overnight, middayUtc), false);

    const disabled = { enabled: false, startHour: 22, endHour: 8, timezone: 'Asia/Kolkata' };
    assert.equal(isWithinQuietHours(disabled, lateNightUtc), false);

    const daytime = { enabled: true, startHour: 10, endHour: 14, timezone: 'Asia/Kolkata' };
    assert.equal(isWithinQuietHours(daytime, middayUtc), true);
    assert.equal(isWithinQuietHours(daytime, lateNightUtc), false);
  });
});
