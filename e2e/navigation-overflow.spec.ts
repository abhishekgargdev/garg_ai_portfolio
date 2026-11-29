import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'small-mobile-320', width: 320, height: 720 },
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`Smart Island Navigation causes zero horizontal overflow at ${vp.name} (${vp.width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/', { waitUntil: 'networkidle' });

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

    // Ensure no primary nav link wraps onto two lines
    const wrappedLinks = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('nav[aria-label="Primary"] a'));
      return links.filter((el) => el.getBoundingClientRect().height > 44).length;
    });
    expect(wrappedLinks).toBe(0);
  });
}

test('Desktop MegaMenu opens and Escape restores focus to trigger', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });

  const trigger = page.getByRole('button', { name: 'Toggle all sections menu' });
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'All portfolio sections' });
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('Command Palette opens with Ctrl+K and never exposes admin routes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette).toBeVisible();

  const input = palette.getByRole('combobox');
  await input.fill('admin');
  await expect(palette.getByText(/No matching sections/i)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(palette).toBeHidden();
});
