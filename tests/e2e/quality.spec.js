const Axe = require('@axe-core/playwright').default;
const { test, expect, db, logInAdmin } = require('./helpers');
const { build } = require('../../functions/data/marketing-plan');

const PAGES = ['', 'packages.html', 'package-detail.html?slug=kenya-big-five', 'gallery.html', 'reviews.html', 'about.html', 'contact.html', 'destinations.html', 'destination.html?slug=quality-place', 'page.html?slug=quality-page', 'partners.html', 'faq.html', 'trip.html', 'partner-documents.html', 'login.html', 'signup.html', 'terms.html', 'privacy.html', '404.html'];
const scan = async (page) => {
  const { violations } = await new Axe({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);
};
const settle = (page) => page.evaluate(() => Promise.race([new Promise((r) => { setTimeout(r, 1500); }), Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))]));
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.beforeAll(async () => {
  const photo = '/assets/images/lion-pride.jpg';
  await db.doc('destinations/quality-place').set({ name: 'Quality Place', country: 'Kenya', status: 'published', summary: 'A place.', body: '## Heading\n\nText.\n\n- One\n- Two', highlights: ['One'], bestTime: 'June', heroImage: photo, searchTerm: 'mara' });
  await db.doc('pages/quality-page').set({ title: 'Quality page', status: 'published', body: 'Text.', builtIn: false });
  await db.doc('customers/c1').set({ name: 'Quality Customer', email: 'q@example.test', phone: '+254700000099', phoneDigits: '254700000099', tags: [], source: 'phone' });
  await db.doc('leads/l1').set({ title: 'Quality lead', customerId: 'c1', customerName: 'Quality Customer', stage: 'qualified', source: 'phone', valueUsd: 100, nextFollowUp: '2020-01-01', createdAt: new Date() });
  await db.doc('tasks/t1').set({ title: 'Quality task', area: 'sales', status: 'open', priority: 'high', dueDate: '2020-01-01', assigneeUid: 'demo-admin', relatedType: 'leads', relatedId: 'l1' });
  await db.doc('conversations/wa_254700000099').set({ customerId: 'c1', customerName: 'Quality Customer', status: 'waiting_staff', channel: 'whatsapp', lastMessage: 'Hello', lastMessageAt: new Date(), assigneeUid: null });
  await db.doc('conversations/wa_254700000099/messages/m1').set({ direction: 'in', body: 'Hello', delivery: 'recorded', sentAt: new Date() });
  await db.doc('emails/e1').set({ kind: 'quote', area: 'sales', to: 'q@example.test', subject: 'Quality quote', state: 'bounced', reason: 'Unknown mailbox', relatedType: 'bookings', relatedId: 'demo1', createdAt: new Date() });
  await db.doc('suppliers/s1').set({ name: 'Quality Lodge', type: 'accommodation', status: 'under_review', checks: { licence: true }, checkLog: {}, licenceExpiry: '2020-01-01' });
  const monday = new Date(Date.now() + 86400000 * ((8 - new Date().getDay()) % 7 || 7)).toISOString().slice(0, 10);
  for (const [collection, id, data] of build(monday).slice(0, 6)) await db.collection(collection).doc(`q${id}`).set(data);
});
test.afterAll(async () => {
  for (const path of ['destinations/quality-place', 'pages/quality-page', 'customers/c1', 'leads/l1', 'tasks/t1', 'suppliers/s1', 'emails/e1']) await db.doc(path).delete();
  await db.recursiveDelete(db.doc('conversations/wa_254700000099'));
  for (const name of ['campaigns', 'contentItems']) await db.recursiveDelete(db.collection(name));
});

for (const [name, theme, viewport] of [['desktop, light', 'light', { width: 1366, height: 850 }], ['phone, dark', 'dark', { width: 375, height: 812 }], ['small phone, light', 'light', { width: 320, height: 640 }]]) {
  test(`public pages are accessible and fit the screen (${name})`, async ({ page }) => {
    test.setTimeout(300000);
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
    test.setTimeout(400000);
    await page.setViewportSize(viewport);
    await page.goto('/admin/');
    await expect(page.getByLabel('Password')).toBeVisible();
    expect.soft(await scan(page), 'sign in').toEqual([]);
    await logInAdmin(page);
    for (const id of ['dashboard', 'tasks', 'tasks/t1', 'bookings', 'bookings/demo1', 'inquiries', 'leads', 'leads/l1', 'customers', 'customers/c1', 'care', 'care/wa_254700000099', 'suppliers', 'suppliers/s1',
      'packages', 'destinations', 'destinations/quality-place', 'pages', 'pages/about', 'gallery', 'reviews', 'calendar', 'calendar/new', 'campaigns', 'team', 'automation', 'activity', 'settings', 'notifications', 'reports', 'emails', 'payments', 'faqs', 'faqs/new', 'people', 'people/new', 'offers', 'offers/new', 'media', 'publishing', 'department']) {
      await page.goto(`/admin/#${id}`);
      await expect(page.getByText('Loading...')).toHaveCount(0);
      await page.waitForTimeout(400);
      await expect.soft(page.getByText(/could not be loaded|Unavailable/), `${id} loads`).toHaveCount(0);
      expect.soft(await scan(page), id).toEqual([]);
      expect.soft(await fits(page), `${id} scrolls sideways`).toBe(true);
    }
    await page.goto('/admin/#packages');
    await page.getByRole('button', { name: 'Amboseli Elephant Safari' }).click();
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
