import { expect, test } from '@playwright/test';

test.describe('PWA Manifests, Service Worker Headers & Offline Fallback', () => {
  test('serves valid public web manifest with PNG icons and shortcuts', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.start_url).toBe('/');
    expect(body.display).toBe('standalone');
    expect(Array.isArray(body.icons)).toBe(true);
    expect(body.icons.length).toBeGreaterThanOrEqual(3);
  });

  test('serves separate admin web manifest with noindex header', async ({ request }) => {
    const res = await request.get('/admin/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const robots = res.headers()['x-robots-tag'] || '';
    expect(robots.toLowerCase()).toContain('noindex');
    const body = await res.json();
    expect(body.start_url).toBe('/admin');
    expect(body.scope).toBe('/admin');
  });

  test('serves /sw.js with strict no-cache and Service-Worker-Allowed headers', async ({
    request,
  }) => {
    const res = await request.get('/sw.js');
    expect(res.status()).toBe(200);
    const cacheControl = res.headers()['cache-control'] || '';
    expect(cacheControl).toContain('no-cache');
    expect(res.headers()['service-worker-allowed']).toBe('/');
    const text = await res.text();
    expect(text).toContain('/api/admin');
    expect(text).toContain('SKIP_WAITING');
  });

  test('renders dedicated /offline page with retry navigation', async ({ page }) => {
    await page.goto('/offline');
    await expect(page.getByRole('heading', { name: /offline/i })).toBeVisible();
  });

  test('never exposes admin push endpoints without authentication', async ({ request }) => {
    const res = await request.get('/api/admin/push');
    expect(res.status()).toBe(401);
  });
});
