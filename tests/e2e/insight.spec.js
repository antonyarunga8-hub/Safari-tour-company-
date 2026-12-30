/** Visit counting, payment records and posting: off until switched on, and honest about what they do. */
const Axe = require('@axe-core/playwright').default;
const { test, expect, db, logInAdmin } = require('./helpers');

test.describe.configure({ timeout: 300000 });
const settings = { site: { visitorStats: false }, finance: { records: false }, social: { posting: false } };
test.afterAll(async () => {
  for (const [id, data] of Object.entries(settings)) await db.doc(`settings/${id}`).set(data, { merge: true });
  for (const name of ['visitStats', 'payments', 'refunds']) await db.recursiveDelete(db.collection(name));
});
const visits = async () => (await db.collection('visitStats').get()).docs.reduce((n, d) => n + (d.data().views || 0), 0);
const question = (page) => page.getByRole('region', { name: 'Counting visits' });
const violations = async (page) => (await new Axe({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);

test('visitors are asked before they are counted, and can change their mind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/packages.html');
  await page.waitForTimeout(2000);
  await expect(question(page)).toHaveCount(0); // switched off
  await logInAdmin(page);
  await page.goto('/admin/#settings');
  await page.getByRole('button', { name: 'Start counting' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start counting' }).click();
  await expect(page.getByText('The website now asks visitors')).toBeVisible();

  for (const [width, theme] of [[375, 'dark'], [1366, 'light']]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((t) => localStorage.setItem('theme', t), theme);
    await page.goto('/packages.html');
    await expect(question(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // The fixed menu must not cover the question.
    const [bar, text] = await Promise.all([page.locator('.navbar').boundingBox(), question(page).locator('p').boundingBox()]);
    expect(text.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  }
  await question(page).getByRole('button', { name: 'No, thanks' }).click();
  await page.goto('/about.html');
  await page.waitForTimeout(2000);
  await expect(question(page)).toHaveCount(0);
  expect(await visits()).toBe(0);

  await page.goto('/privacy.html');
  await expect(page.locator('#visit-choice')).toContainText('visits are not counted');
  await page.getByRole('button', { name: 'Allow counting' }).click();
  await expect(page.locator('#visit-choice')).toContainText('visits are counted');
  await page.goto('/packages.html');
  await expect.poll(visits).toBe(1);
  await page.goto('/privacy.html');
  await page.getByRole('button', { name: 'Stop counting my visits' }).click();
  await page.goto('/about.html');
  await page.waitForTimeout(2000);
  expect(await visits()).toBe(1);
  await page.goto('/admin/#reports');
  await expect(page.getByRole('group', { name: 'Pages viewed' })).toContainText('Safaris');
});

test('payment records: written down, refund approved, checked against a statement', async ({ page }) => {
  await logInAdmin(page);
  await page.goto('/admin/#bookings/demo1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record payment' })).toHaveCount(0);
  await page.goto('/admin/#payments');
  await expect(page.getByText('Payment records are switched off.')).toBeVisible();
  await page.goto('/admin/#settings');
  await page.getByRole('button', { name: 'Switch records on' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Switch on' }).click();
  await expect(page.getByText('Payment records are on.')).toBeVisible();

  await page.goto('/admin/#bookings/demo1');
  const status = (await db.doc('bookings/demo1').get()).data().status;
  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog').last();
  await dialog.getByLabel('Method').selectOption('bank');
  await dialog.getByLabel('Amount received').fill('500');
  await dialog.getByLabel('Bank, M-Pesa or receipt number').fill('TEST-1');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByText('Payment recorded.')).toBeVisible();
  await expect(page.getByRole('dialog').first()).toContainText('Received $500');
  expect((await db.doc('bookings/demo1').get()).data().status).toBe(status);

  await page.getByRole('button', { name: 'Ask for a refund' }).click();
  await page.getByRole('dialog').last().getByLabel('Refund (USD)').fill('100');
  await page.getByRole('dialog').last().getByLabel('Reason').fill('Test reason');
  await page.getByRole('dialog').last().getByRole('button', { name: 'Ask a manager' }).click();
  await expect(page.getByRole('dialog').first()).toContainText('Waiting for a manager');
  await page.goto('/admin/#payments');
  await page.getByRole('button', { name: /^Approve: / }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('group', { name: 'Refunds' })).toContainText('Approved, not sent yet');
  await page.getByLabel('Lines from the statement').fill('TEST-1, 450\nOTHER, 20');
  await page.getByRole('button', { name: 'Compare' }).click();
  const differences = page.getByRole('group', { name: 'Differences' });
  await expect(differences).toContainText('Different amount');
  await expect(differences).toContainText('Not in our records');
  await expect(page.getByText('Compared. Nothing was changed.')).toBeHidden({ timeout: 20000 });
  expect(await violations(page)).toEqual([]);
});

test('posting stays a manual step while no page is connected', async ({ page }) => {
  await db.doc('contentItems/post1').set({ title: 'Test post', channel: 'facebook', campaignId: 'none', caption: 'Text', hashtags: '', linkPath: '/', imageUrl: '', status: 'approved', scheduledDate: '2027-01-05', createdAt: new Date() });
  await db.doc('settings/social').set({ posting: true });
  await logInAdmin(page);
  await page.goto('/admin/#calendar/post1');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Mark as published' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Post to Facebook' })).toHaveCount(0);
  await page.goto('/admin/#automation');
  await expect(page.getByText('Posting to Facebook: not connected')).toBeVisible();
  await expect(page.getByText('Online payments: not connected')).toBeVisible();
  await db.doc('contentItems/post1').delete();
});
