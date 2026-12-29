const fs = require('fs');
const { test, expect, db, logIn, logInAdmin } = require('./helpers');

const XSS = '<img src=x onerror="window.__xss=1">';
const open = async (page, name) => page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name }).click();
const booking = (over) => ({
  type: 'booking', reference: 'WST-TEST0001', packageId: 'package-kenya-big-five', packageTitle: 'Kenya Big Five Safari',
  customer: { name: 'Admin Case', email: 'case@example.test', phone: '+254700000000' }, guests: 2, startDate: '2027-08-01', endDate: '2027-08-05',
  roomType: 'lodge', specialRequests: '', totalPrice: 3000, status: 'pending', createdAt: new Date(), notifications: { customer: 'not_configured' }, ...over,
});

test('visitors get the sign-in form and customers are refused', async ({ page }) => {
  await logInAdmin(page, 'customer@example.test');
  await expect(page.getByRole('heading', { name: 'Access not granted' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
});

test('a role in the profile document does not open the portal', async ({ page }) => {
  await db.doc('users/demo-customer').set({ role: 'admin' }, { merge: true });
  await logInAdmin(page, 'customer@example.test');
  await expect(page.getByRole('heading', { name: 'Access not granted' })).toBeVisible();
});

test('a customer cannot write around the interface', async ({ page }) => {
  test.setTimeout(300000); // starts three functions in turn
  await logIn(page);
  await expect(page).not.toHaveURL(/login/);
  const results = await page.evaluate(async () => {
    const { db: database, callFunction } = await import('/assets/js/firebase-config.js');
    const { doc, updateDoc, getDoc } = await import('firebase/firestore');
    const attempt = (promise) => promise.then(() => 'allowed', (e) => String(e.code));
    return [
      await attempt(updateDoc(doc(database, 'bookings/demo1'), { status: 'confirmed' })),
      await attempt(updateDoc(doc(database, 'packages/package-kenya-big-five'), { priceFrom: 1 })),
      await attempt(getDoc(doc(database, 'bookingNotes/demo1'))),
      await attempt(callFunction('updateBooking', { bookingId: 'demo1', status: 'confirmed' })),
      await attempt(callFunction('setAdminRole', { email: 'customer@example.test', admin: true })),
      await attempt(callFunction('deleteRecord', { collection: 'bookings', id: 'demo1' })),
    ];
  });
  expect(results).toEqual(['permission-denied', 'permission-denied', 'permission-denied', 'functions/permission-denied', 'functions/permission-denied', 'functions/permission-denied']);
});

test('text from visitors is shown as text', async ({ page }) => {
  await db.doc('bookings/xss').set(booking({ reference: 'WST-XSS00001', customer: { name: XSS, email: 'x@example.test', phone: '' }, specialRequests: XSS }));
  await db.doc('inquiries/xss').set({ name: XSS, email: 'x@example.test', subject: 'other', message: XSS, status: 'new', createdAt: new Date() });
  await db.doc('reviews/xss').set({ name: XSS, packageId: 'x', rating: 1, comment: XSS, status: 'pending', createdAt: new Date() });
  await logInAdmin(page);
  await open(page, /Bookings/);
  await page.getByRole('button', { name: 'WST-XSS00001' }).click();
  await expect(page.getByRole('dialog')).toContainText(XSS);
  await page.keyboard.press('Escape');
  await open(page, /Inquiries/);
  await expect(page.locator('main')).toContainText(XSS);
  await open(page, /Reviews/);
  await expect(page.locator('main')).toContainText(XSS);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  for (const path of ['bookings/xss', 'inquiries/xss', 'reviews/xss']) await db.doc(path).delete();
});

test('a booking is noted, confirmed and completed, with only valid steps offered', async ({ page }) => {
  await db.doc('bookings/flow').set(booking());
  await logInAdmin(page);
  await open(page, /Bookings/);
  await page.getByRole('button', { name: 'WST-TEST0001' }).click();
  const dialog = page.getByRole('dialog').first();
  await expect(dialog.getByRole('button', { name: 'Mark completed' })).toHaveCount(0);
  await dialog.getByLabel('Staff note').fill('Lodge has space');
  await dialog.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Note saved.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('dialog', { name: /Confirm: WST-TEST0001/ }).getByRole('button', { name: 'Confirm', exact: true }).click();
  await dialog.getByRole('button', { name: 'Mark completed' }).click();
  await page.getByRole('dialog', { name: /Mark completed: WST/ }).getByRole('button', { name: 'Mark completed' }).click();
  await expect(dialog.getByRole('button', { name: /Cancel booking|Confirm/ })).toHaveCount(0);
  expect((await db.doc('bookings/flow').get()).data()).toMatchObject({ status: 'completed', updatedBy: 'demo-admin' });
  expect((await db.doc('bookingNotes/flow').get()).data().note).toBe('Lodge has space');
  await page.keyboard.press('Escape');
  await open(page, /Activity/);
  await expect(page.locator('main')).toContainText('booking.completed');
  await expect(page.locator('main')).toContainText('admin@example.test');
});

test('a quote must be priced before it is confirmed', async ({ page }) => {
  await db.doc('bookings/quote').set(booking({ type: 'quote', reference: 'WST-QUOTE001', totalPrice: null }));
  await logInAdmin(page);
  await open(page, /Bookings/);
  await page.getByRole('button', { name: 'WST-QUOTE001' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toBeDisabled();
  await dialog.getByLabel('Quoted total (USD)').fill('8200');
  await dialog.getByRole('button', { name: 'Save total' }).click();
  await expect(dialog).toContainText('$8,200');
  await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toBeEnabled();
});

test('old bookings without a date or reference still appear, and exports are safe', async ({ page }) => {
  await db.doc('bookings/legacy').set({ customer: { name: '=HYPERLINK("http://bad.test")', email: 'old@example.test' }, packageTitle: 'Old Safari', guests: 2, travelDates: 'July' });
  await logInAdmin(page);
  await open(page, /Bookings/);
  await page.getByLabel(/Search reference/).fill('old@example.test');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export these' }).click()]);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv).toContain('"\'=HYPERLINK(""http://bad.test"")"');
  expect(csv.trim().split('\r\n')).toHaveLength(2);
});

test('a package is created hidden, published, edited and deleted', async ({ page }) => {
  await logInAdmin(page);
  await open(page, /Packages/);
  await page.getByRole('button', { name: 'New package' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title', { exact: true }).fill('Test Coast Safari');
  await dialog.getByLabel('Destination').fill('Lamu, Kenya');
  await dialog.getByLabel('Price per person').fill('900');
  await dialog.getByLabel('Duration').fill('2');
  await dialog.getByLabel('Included in the price').fill('Park fees\nLunch');
  await dialog.getByRole('button', { name: 'Add a day' }).click();
  await dialog.getByLabel('Day 1 title').fill('Arrival');
  await dialog.locator('input[type="file"]').setInputFiles('public/assets/images/lion-pride-640.webp');
  await expect(dialog.getByAltText('Photo 1')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save package' }).click();
  await expect(dialog).toHaveCount(0);
  const ref = db.doc('packages/package-test-coast-safari');
  const saved = (await ref.get()).data();
  expect(saved).toMatchObject({ isActive: false, priceFrom: 900, inclusions: ['Park fees', 'Lunch'], itinerary: [{ day: 1, title: 'Arrival', description: '' }] });
  expect(saved.rating).toBeUndefined();

  await page.getByRole('button', { name: 'Hidden: publish Test Coast Safari' }).click();
  await expect(page.getByRole('button', { name: 'Published: hide Test Coast Safari' })).toBeVisible();
  const site = await page.context().newPage();
  await site.goto('/package-detail.html?slug=test-coast-safari');
  await expect(site.locator('main')).toContainText('Park fees');
  await site.close();

  await page.getByRole('button', { name: 'New package' }).click();
  await dialog.getByLabel('Title', { exact: true }).fill('Test Coast Safari');
  await dialog.getByLabel('Destination').fill('x');
  await dialog.getByLabel('Price per person').fill('1');
  await dialog.getByLabel('Duration').fill('1');
  await dialog.getByRole('button', { name: 'Save package' }).click();
  await expect(page.getByText('A package with this title already exists')).toBeVisible();
  await page.getByRole('button', { name: 'Discard' }).click();

  await page.getByRole('button', { name: 'Delete Test Coast Safari' }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect.poll(async () => (await ref.get()).exists).toBe(false);
});

test('approving a review publishes it and updates the rating', async ({ page }) => {
  await logInAdmin(page);
  await open(page, /Reviews/);
  const card = page.locator('main div').filter({ has: page.getByRole('heading', { name: 'Demo Reviewer Two' }) }).last().locator('xpath=ancestor-or-self::div[.//button][1]');
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Review approved and published.')).toBeVisible();
  await expect.poll(async () => (await db.doc('packages/package-kenya-big-five').get()).data(), { timeout: 45000 }).toMatchObject({ rating: 4, reviewCount: 2 });
});

test('the exchange rate appears on safari pages, and inquiries can be answered', async ({ page }) => {
  await logInAdmin(page);
  await open(page, /Settings/);
  await page.getByLabel('KES for 1 USD').fill('130');
  await page.locator('form').filter({ hasText: 'KES' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Exchange rate saved.')).toBeVisible();
  const site = await page.context().newPage();
  await site.goto('/package-detail.html?slug=kenya-big-five');
  await expect(site.locator('.price-kes').first()).toContainText('195,000');
  await site.close();
  await open(page, /Inquiries/);
  await page.getByRole('button', { name: 'Mark answered' }).first().click();
  await expect(page.getByText('Message updated.')).toBeVisible();
});

test('access is granted only to verified accounts and never removed from yourself', async ({ page }) => {
  await logInAdmin(page);
  await open(page, /Settings/);
  await page.getByLabel('Email address', { exact: true }).fill('nobody@example.test');
  await page.getByRole('button', { name: 'Give access' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Give access' }).click();
  await expect(page.getByText('No account uses that email')).toBeVisible();
  await page.getByLabel('Email address', { exact: true }).fill('admin@example.test');
  await expect(page.getByRole('button', { name: 'Remove access' })).toBeDisabled();
});

test('a removed administrator is refused at the next sign-in', async ({ page }) => {
  const { auth } = require('firebase-admin');
  await auth().createUser({ uid: 'former', email: 'former@example.test', password: 'emulator-only', emailVerified: true });
  await auth().setCustomUserClaims('former', { admin: true });
  await logInAdmin(page, 'former@example.test');
  await expect(page.getByRole('link', { name: /Awaiting confirmation/ })).toBeVisible();
  await auth().setCustomUserClaims('former', { admin: false });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await logInAdmin(page, 'former@example.test');
  await expect(page.getByRole('heading', { name: 'Access not granted' })).toBeVisible();
});

test('a failed load is reported, not shown as an empty list', async ({ page }) => {
  await logInAdmin(page);
  await expect(page.getByRole('link', { name: /Awaiting confirmation/ })).toBeVisible();
  const setRules = async (content) => {
    const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-wild-safari:securityRules`, {
      method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
    });
    expect(response.ok).toBe(true);
  };
  try {
    await setRules("rules_version = '2'; service cloud.firestore { match /databases/{d}/documents { match /{any=**} { allow read, write: if false; } } }");
    await page.reload();
    await expect(page.getByRole('alert').first()).toContainText('could not be loaded');
    await expect(page.locator('main')).not.toContainText('No bookings yet');
  } finally {
    await setRules(fs.readFileSync('firestore.rules', 'utf8'));
  }
});
