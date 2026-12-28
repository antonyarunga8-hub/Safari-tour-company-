const path = require('path');
const base = require('@playwright/test');
const { SDK_CACHE } = require('./setup');
const admin = require('firebase-admin');
require('../../scripts/lib-target').resolveTarget([]);

if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-wild-safari' });
const db = admin.firestore();

/** Fails any test whose page throws a script error. */
const test = base.test.extend({
  page: async ({ page }, use) => {
    // Fonts come from another server and are not under test.
    await page.context().route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
    await page.context().route('https://www.gstatic.com/firebasejs/**', (route) => route.fulfill({
      path: path.join(SDK_CACHE, ...new URL(route.request().url()).pathname.split('/').slice(2)),
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
    }));
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await use(page);
    base.expect(errors, 'uncaught script errors').toEqual([]);
  },
});

const PASSWORD = 'emulator-only'; // fixture password from scripts/seed-data.js
const logIn = async (page, email = 'customer@example.test') => {
  await page.goto('/login.html');
  await page.locator('main input[type="email"]').fill(email);
  await page.locator('main input[type="password"]').fill(PASSWORD);
  await page.locator('main button[type="submit"]').click();
};
const logInAdmin = async (page, email = 'admin@example.test') => {
  await page.goto('/admin/');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

const fillBooking = async (page, { name = 'Test Traveller', email = 'traveller@example.test', guests = '3' } = {}) => {
  await page.locator('#start-date').fill('2027-09-10');
  await page.locator('#btn-next').click();
  await page.locator('#guest-count').fill(guests);
  await page.locator('#btn-next').click();
  await page.locator('#contact-name').fill(name);
  await page.locator('#contact-email').fill(email);
  await page.locator('#contact-phone').fill('+254 711 222 333');
  await page.locator('#btn-next').click();
};

module.exports = { test, expect: base.expect, db, logIn, logInAdmin, fillBooking };
