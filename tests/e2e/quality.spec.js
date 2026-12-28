const Axe = require('@axe-core/playwright').default;
const { test, expect, logInAdmin } = require('./helpers');

const PAGES = ['', 'packages.html', 'package-detail.html?slug=kenya-big-five', 'gallery.html', 'reviews.html', 'about.html', 'contact.html', 'login.html', 'signup.html', 'terms.html', 'privacy.html', '404.html'];
const scan = async (page) => {
  const { violations } = await new Axe({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);
};
const settle = (page) => page.evaluate(() => Promise.race([new Promise((r) => { setTimeout(r, 1500); }), Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))]));
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const [name, theme, viewport] of [['desktop, light', 'light', { width: 1366, height: 850 }], ['phone, dark', 'dark', { width: 375, height: 812 }], ['small phone, light', 'light', { width: 320, height: 640 }]]) {
  test(`public pages are accessible and fit the screen (${name})`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize(viewport);
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const path of PAGES) {
      await test.step(path || 'home', async () => {
        await page.goto(`/${path}`);
        await page.waitForTimeout(1200); // Firestore keeps a connection open, so the network never goes idle
        await settle(page);
        expect.soft(await scan(page), path).toEqual([]);
        expect.soft(await fits(page), `${path} scrolls sideways`).toBe(true);
      });
    }
  });
}

test('booking dialog and mobile menu are accessible and keep focus', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/package-detail.html?slug=kenya-big-five');
  await page.locator('#start-booking-btn').click();
  await expect(page.locator('#start-date')).toBeFocused();
  await settle(page);
  expect(await scan(page)).toEqual([]);
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement.closest('#booking-modal'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#start-booking-btn')).toBeFocused();
  await page.locator('.hamburger').click();
  await expect(page.locator('.nav-drawer')).toBeVisible();
  await settle(page);
  expect(await scan(page)).toEqual([]);
});

for (const viewport of [{ width: 1366, height: 850 }, { width: 375, height: 812 }]) {
  test(`staff portal is accessible and fits (${viewport.width}px)`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize(viewport);
    await page.goto('/admin/');
    await expect(page.getByLabel('Password')).toBeVisible();
    expect.soft(await scan(page), 'sign in').toEqual([]);
    await logInAdmin(page);
    for (const id of ['dashboard', 'bookings', 'inquiries', 'reviews', 'packages', 'gallery', 'activity', 'settings']) {
      await page.goto(`/admin/#${id}`);
      await expect(page.getByText('Loading...')).toHaveCount(0);
      await page.waitForTimeout(400);
      expect.soft(await scan(page), id).toEqual([]);
      expect.soft(await fits(page), `${id} scrolls sideways`).toBe(true);
    }
    await page.goto('/admin/#packages');
    await page.getByRole('button', { name: 'Edit Amboseli Elephant Safari' }).click();
    expect.soft(await scan(page), 'package editor').toEqual([]);
  });
}

test('pages carry security headers', async ({ request }) => {
  for (const path of ['/', '/packages.html', '/admin/']) {
    const headers = (await request.get(path)).headers();
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'");
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
  }
  // Google sign-in frames its helper page under /__/auth/, so that path must stay frameable.
  const [rule] = require('../../firebase.json').hosting.headers;
  expect(rule.source).toBe('!/__/**');
});
