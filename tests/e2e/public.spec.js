const { test, expect, db, logIn, fillBooking } = require('./helpers');

const bookingsFor = async (email) => (await db.collection('bookings').where('customer.email', '==', email).get()).docs.map((d) => d.data());
const openPackage = (page) => page.goto('/package-detail.html?slug=kenya-big-five');

test('home page shows live packages and searches the catalogue', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.card-title').first()).toHaveText(/Amboseli Elephant Safari/);
  await page.locator('#search-widget select').first().selectOption('serengeti');
  await page.locator('#search-widget button[type="submit"]').click();
  await expect(page).toHaveURL(/packages/);
  await expect(page.locator('.card-title')).toHaveCount(3);
});

test('catalogue filters, reports no match, and clears', async ({ page }) => {
  await page.goto('/packages.html');
  await expect(page.locator('.card-title')).toHaveCount(6);
  await page.getByLabel('Search', { exact: true }).fill('gorilla');
  await expect(page.locator('.card-title')).toHaveText([/Gorilla Trekking/]);
  await page.getByLabel('Search', { exact: true }).fill('polar bear');
  await page.locator('#clear-filters').click();
  await expect(page.locator('.card-title')).toHaveCount(6);
});

test('a visitor sends a booking request that is stored as pending, not confirmed', async ({ page }) => {
  await openPackage(page);
  await page.locator('#start-booking-btn').click();
  await page.locator('#btn-next').click();
  await expect(page.locator('#step-1 .field-error')).toBeVisible();
  await fillBooking(page);
  await expect(page.locator('#booking-total-price')).toHaveText('$4,500');
  await page.locator('#btn-submit').click();
  await expect(page.locator('#step-4 .field-error')).toBeVisible(); // terms not accepted
  await page.locator('#terms-agree').check();
  await page.locator('#btn-submit').click();
  await expect(page.locator('#booking-done-view')).toContainText('not confirmed yet');
  await expect(page.locator('#trip-link')).toHaveAttribute('href', /^\/trip\.html#.+\..+/);
  const reference = await page.locator('.booking-reference').textContent();
  const [stored, ...others] = await bookingsFor('traveller@example.test');
  expect(others).toHaveLength(0);
  expect(stored).toMatchObject({ reference, status: 'pending', guests: 3, totalPrice: 4500, startDate: '2027-09-10', endDate: '2027-09-14' });
});

test('a quote request carries no price', async ({ page }) => {
  await openPackage(page);
  await page.locator('#start-quote-btn').click();
  await fillBooking(page, { email: 'quote@example.test', guests: '30' });
  await expect(page.locator('#booking-total-price')).toHaveText('We will send you a quote');
  await page.locator('#terms-agree').check();
  await page.locator('#btn-submit').click();
  await expect(page.locator('#booking-done-view')).toContainText('Quote request received');
  expect((await bookingsFor('quote@example.test'))[0]).toMatchObject({ type: 'quote', totalPrice: null, guests: 30 });
});

test('a failed booking says so and never shows success', async ({ page }) => {
  await page.route('**/createBooking', (route) => route.abort());
  await openPackage(page);
  await page.locator('#start-booking-btn').click();
  await fillBooking(page, { email: 'offline@example.test' });
  await page.locator('#terms-agree').check();
  await page.locator('#btn-submit').click();
  await expect(page.locator('#booking-error')).toContainText('Nothing was submitted');
  await expect(page.locator('#booking-done-view')).toBeHidden();
  expect(await bookingsFor('offline@example.test')).toHaveLength(0);
});

test('contact form validates, stores the message, and reports failures', async ({ page }) => {
  await page.goto('/contact.html?subject=custom');
  await expect(page.getByLabel('Subject')).toHaveValue('custom');
  const send = page.getByRole('button', { name: 'Send Message' });
  await send.click();
  await expect(page.locator('main .field-error').first()).toBeVisible();
  await page.getByLabel('Full Name').fill('Contact Tester');
  await page.locator('main').getByLabel('Email Address').fill('contact@example.test');
  await page.getByLabel('Message').fill('We would like a private safari in July.');
  await page.route('**/sendContactInquiry', (route) => route.abort());
  await send.click();
  await expect(page.locator('body')).toContainText('Nothing was submitted');
  await page.unroute('**/sendContactInquiry');
  await send.click();
  await expect.poll(async () => (await db.collection('inquiries').where('email', '==', 'contact@example.test').get()).size).toBe(1);
});

test('newsletter sign-up is stored once', async ({ page }) => {
  await page.goto('/about.html');
  await page.locator('#newsletter-email').fill('news@example.test');
  await page.locator('.newsletter-btn').click();
  await expect.poll(async () => (await db.collection('newsletterSubscribers').where('email', '==', 'news@example.test').get()).size).toBe(1);
});

test('a wrong password is refused and creates no session', async ({ page }) => {
  await page.goto('/login.html');
  await page.locator('main input[type="email"]').fill('customer@example.test');
  await page.locator('main input[type="password"]').fill('not-the-password');
  await page.locator('main button[type="submit"]').click();
  await expect(page.getByRole('alert').filter({ hasText: /\S/ }).first()).toBeVisible();
  await page.goto('/account.html');
  await expect(page).toHaveURL(/login/);
});

test('a customer signs up and reaches an empty account', async ({ page }) => {
  await page.goto('/signup.html');
  const form = page.locator('main form');
  await form.locator('input[type="text"]:not([name="website"])').first().fill('New Person');
  await form.locator('input[type="email"]').fill('new-person@example.test');
  for (const field of await form.locator('input[type="password"]').all()) await field.fill('Long-enough-1');
  for (const box of await form.locator('input[type="checkbox"]').all()) await box.check();
  await form.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/signup/);
  await page.goto('/account.html');
  await expect(page.locator('#trips')).toContainText('No trips yet');
  await expect(page.locator('#verify-banner')).toBeVisible();
  await expect(page.locator('#login-methods')).toHaveText('You can log in with your email and password.');
  await expect(page.getByRole('button', { name: 'Connect Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out on every device' }).click();
  await expect(page).toHaveURL(/login/);
});

test('a customer sees only their own trips', async ({ page }) => {
  await logIn(page);
  await expect(page).not.toHaveURL(/login/);
  await page.goto('/account.html');
  await expect(page.locator('.trip-card')).toHaveCount(2);
  await expect(page.locator('#trips')).toContainText('Awaiting confirmation');
  await expect(page.locator('#trips')).not.toContainText('Test Traveller');
});

test('only approved reviews and confirmed facts are published', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('#guest-reviews-list .review-card');
  await expect(cards.first()).toBeVisible();
  const approved = (await db.collection('reviews').where('status', '==', 'approved').get()).docs.map((d) => d.data().comment);
  for (const text of await cards.locator('p:first-of-type').allTextContents()) expect(approved).toContain(text);
  // Held back until the owner confirms them: see docs/CLAIMS-REGISTER.md.
  for (const path of ['/', '/about.html', '/contact.html', '/reviews.html', '/package-detail.html?slug=kenya-big-five']) {
    await page.goto(path);
    await expect(page.locator('main')).not.toContainText(/5000\+|award|guaranteed sighting|since 2010|Founded in|123 Safari/i);
  }
});

test('a review waits for approval and cannot be repeated', async ({ page }) => {
  await logIn(page);
  await expect(page).not.toHaveURL(/login/);
  const write = async () => {
    await page.goto('/reviews.html');
    await expect(page.locator('.review-card').first()).toBeVisible();
    await page.locator('#write-review-btn').click();
    await page.locator('#review-package').selectOption('package-kenya-big-five');
    await page.locator('.star-rating label').first().click();
    await page.locator('#review-comment').fill('We saw lions on the first morning <img src=x onerror=alert(1)>');
    await page.locator('#write-review-form button[type="submit"]').click();
  };
  await write();
  await expect(page.locator('#toast-container')).toContainText('once our team has approved it');
  const ref = db.doc('reviews/demo-customer_package-kenya-big-five');
  await expect.poll(async () => (await ref.get()).data()?.verifiedBooking).toBe(true);
  expect((await ref.get()).data()).toMatchObject({ status: 'pending', rating: 5 });
  await write();
  await expect(page.locator('#toast-container')).toContainText('review each safari once');
});

test('gallery opens, moves and closes with the keyboard', async ({ page }) => {
  await page.goto('/gallery.html');
  await page.waitForTimeout(1500); // let the managed photos replace the built-in ones
  const first = page.locator('.gallery-item').first();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lightbox-caption')).toHaveText('Lion Pride');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.lightbox-caption')).toHaveText('Sunset Acacia');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lightbox')).toBeHidden();
  await expect(first).toBeFocused();
});

test('an unknown safari and an unknown page explain themselves', async ({ page }) => {
  await page.goto('/package-detail.html?slug=does-not-exist');
  await expect(page.locator('main')).toContainText(/not (found|available)|could not find/i);
  const response = await page.goto('/no-such-page');
  expect(response.status()).toBe(404);
  await expect(page.locator('main a').first()).toBeVisible();
});

test('the site still shows safaris when the database is unreachable', async ({ page }) => {
  await page.route('http://127.0.0.1:8280/**', (route) => route.abort());
  await page.goto('/packages.html');
  await expect(page.locator('.card-title')).toHaveCount(6);
});

test('extras are priced, closed dates are refused, and built-in questions show', async ({ page }) => {
  const ref = db.doc('packages/package-kenya-big-five');
  await ref.set({ extras: [{ name: 'Balloon flight', priceUsd: 450, per: 'person', description: '' }, { name: 'Private guide', priceUsd: 200, per: 'group', description: '' }], unavailable: [{ from: '2027-05-01', to: '2027-05-20', note: '' }] }, { merge: true });
  await openPackage(page);
  await expect(page.locator('#package-extras li')).toHaveCount(2);
  // A custom quote may ask for closed dates; a booking may not.
  await page.locator('#start-quote-btn').click();
  await page.locator('#start-date').fill('2027-04-29');
  await page.locator('#btn-next').click();
  await expect(page.locator('#guest-count')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#start-booking-btn').click();
  await page.locator('#start-date').fill('2027-04-29');
  await page.locator('#btn-next').click();
  await expect(page.locator('#step-1 .field-error')).toContainText('not available on these dates');
  await page.locator('#start-date').fill('2027-09-10');
  await page.locator('#btn-next').click();
  await page.locator('#guest-count').fill('2');
  await page.getByLabel(/Balloon flight/).check();
  await page.getByLabel(/Private guide/).check();
  await page.locator('#btn-next').click();
  await page.locator('#contact-name').fill('Extra Person');
  await page.locator('#contact-email').fill('extra@example.test');
  await page.locator('#contact-phone').fill('+254 711 222 444');
  await page.locator('#btn-next').click();
  await expect(page.locator('#booking-total-price')).toHaveText('$4,100');
  await page.locator('#terms-agree').check();
  await page.locator('#btn-submit').click();
  await expect(page.locator('#booking-done-view')).toContainText('not confirmed yet');
  expect((await bookingsFor('extra@example.test'))[0]).toMatchObject({ totalPrice: 4100, guests: 2 });
  await page.locator('#trip-link').click();
  await expect(page.locator('#trip')).toContainText('Balloon flight, Private guide');
  await ref.update({ extras: [], unavailable: [] });
  await page.goto('/faq.html');
  await expect(page.locator('#faq-list details')).toHaveCount(5);
  await page.goto('/packages.html?preview=1');
  await expect(page.locator('#preview-bar')).toContainText('Sign in to the staff portal');
});
