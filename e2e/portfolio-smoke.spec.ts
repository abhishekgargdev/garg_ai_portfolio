import { expect, test } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '';

const AUDIT_VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 640 },
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'wide-1920', width: 1920, height: 1080 },
] as const;

test.describe('Portfolio Responsiveness & Admin Smoke Flow', () => {
  test('public home and login pages render with zero horizontal overflow across 320px–1920px', async ({
    page,
  }) => {
    for (const vp of AUDIT_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      const homeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(homeOverflow, `Horizontal overflow on / at ${vp.name}`).toBe(false);

      await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
      const loginOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(loginOverflow, `Horizontal overflow on /admin/login at ${vp.name}`).toBe(false);
    }
  });

  test('admin login -> create item -> publish -> verify on public view', async ({ page }) => {
    test.skip(
      !ADMIN_EMAIL || !ADMIN_PASSWORD,
      'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (and a configured MongoDB instance) to run the live admin publish smoke test.',
    );

    // 1. Login via /admin/login
    await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
    await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /sign in|login/i }).click();
    await page.waitForURL(/\/admin(\/|$)/, { timeout: 15_000 });

    // 2. Create a draft skill via authenticated admin API using browser session cookie
    const uniqueSkillName = `E2E Smoke Skill ${Date.now()}`;
    const createResult = await page.evaluate(async (name) => {
      const res = await fetch('/api/admin/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          category: 'Backend & APIs',
          proficiency: 90,
          yearsOfExperience: 4,
          status: 'draft',
          visible: true,
        }),
      });
      return res.json();
    }, uniqueSkillName);

    expect(createResult.success).toBe(true);
    const createdId = createResult.data?.id as string;
    expect(createdId).toBeTruthy();

    try {
      // 3. Publish the item
      const publishResult = await page.evaluate(async (id) => {
        const res = await fetch(`/api/admin/skills/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'published', visible: true }),
        });
        return res.json();
      }, createdId);
      expect(publishResult.success).toBe(true);

      // 4. Verify published item appears on public API / view
      const publicRes = await page.request.get(`${BASE_URL}/api/public/skills`);
      expect(publicRes.ok()).toBe(true);
      const publicJson = await publicRes.json();
      expect(publicJson.success).toBe(true);
      const serialized = JSON.stringify(publicJson.data);
      expect(serialized).toContain(uniqueSkillName);
    } finally {
      // Cleanup smoke test item
      await page.evaluate(async (id) => {
        await fetch(`/api/admin/skills/${id}`, { method: 'DELETE' });
      }, createdId);
    }
  });
});
