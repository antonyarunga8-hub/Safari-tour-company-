/**
 * Saves JPEG pictures of the website and staff portal to docs/snapshots.
 *
 *   npm run snapshots
 *
 * Emulators only. Content is the real catalogue and starter drafts; people and
 * bookings are the accounts from scripts/seed-data.js, named "Demo ...".
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const setup = require('../tests/e2e/setup');

const BASE = 'http://127.0.0.1:5200';
const OUT = path.join(__dirname, '..', 'docs', 'snapshots');
const SIZES = { desktop: { width: 1366, height: 850 }, phone: { width: 390, height: 844 } };
const SITE = [
  ['home', '/'], ['packages', '/packages.html'], ['package-detail', '/package-detail.html?slug=kenya-big-five'],
  ['destinations', '/destinations.html'], ['destination', '/destination.html?slug=amboseli'], ['gallery', '/gallery.html'], ['reviews', '/reviews.html'],
  ['about', '/about.html'], ['contact', '/contact.html'], ['partners', '/partners.html'], ['login', '/login.html'], ['signup', '/signup.html'],
  ['privacy', '/privacy.html'], ['terms', '/terms.html'],
];
const PORTAL = [
  ['dashboard'], ['tasks'], ['bookings'], ['booking-detail', 'bookings/demo1'], ['inquiries'], ['leads'], ['customers'], ['care'], ['suppliers'], ['supplier-new', 'suppliers/new'],
  ['packages'], ['destinations'], ['destination-editor', 'destinations/amboseli'], ['pages'], ['page-editor', 'pages/about'], ['gallery'], ['reviews'],
  ['calendar'], ['campaigns'], ['team'], ['automation'], ['activity'], ['settings'],
];

const shoot = async (page, area, size, name) => {
  const dir = path.join(OUT, area, size);
  fs.mkdirSync(dir, { recursive: true });
  // Scroll through first so that lazy photos load.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => { setTimeout(r, 80); }); }
    window.scrollTo(0, 0);
    await Promise.race([new Promise((r) => { setTimeout(r, 8000); }), Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = r; i.onerror = r; })))]);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 75, fullPage: area === 'website' });
};

const signIn = async (page) => {
  await page.goto(`${BASE}/admin/`);
  await page.getByLabel('Email address').fill('admin@example.test');
  await page.getByLabel('Password').fill('emulator-only'); // emulator fixture from seed-data.js
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { level: 1, name: 'Dashboard' }).waitFor();
};
const portalPage = async (page, hash) => {
  await page.goto(`${BASE}/admin/#${hash}`);
  await page.waitForTimeout(900);
  await page.getByText('Loading...').first().waitFor({ state: 'detached' });
  if (await page.getByText(/could not be loaded|Unavailable/).count()) throw new Error(`${hash} shows a load error`);
};

/** Uses the portal's own buttons to add the starter content. */
const prepare = async (page) => {
  await signIn(page);
  await portalPage(page, 'automation');
  await page.getByRole('button', { name: 'Bring in older requests' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Bring in' }).click();
  await page.getByText('Customers and leads are up to date.').waitFor();
  await page.getByRole('button', { name: 'Run now' }).click();
  await page.getByText(/run by hand/).first().waitFor();
  await portalPage(page, 'care');
  await page.getByRole('button', { name: /Templates/ }).click();
  await page.getByRole('button', { name: 'Add starter templates' }).click();
  await page.getByRole('button', { name: 'First reply', exact: true }).waitFor();
  await portalPage(page, 'calendar');
  await page.getByRole('button', { name: 'Add 8-week plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add drafts' }).click();
  await page.getByText('The plan was added as drafts.').waitFor();
  await portalPage(page, 'destinations');
  await page.getByRole('button', { name: 'Add starter drafts' }).click();
  for (const name of ['Masai Mara', 'Amboseli', 'Serengeti', 'Zanzibar', 'Volcanoes National Park']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Take offline' }).waitFor();
    await portalPage(page, 'destinations');
  }
};

const run = async () => {
  await setup();
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
  const open = async (viewport) => {
    const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(60000);
    return page;
  };
  const first = await open(SIZES.desktop);
  await prepare(first);
  await first.context().close();
  for (const [size, viewport] of Object.entries(SIZES)) {
    const page = await open(viewport);
    for (const [name, url] of SITE) {
      await page.goto(BASE + url);
      await page.waitForTimeout(1500);
      await shoot(page, 'website', size, name);
    }
    await page.goto(`${BASE}/admin/`);
    await page.getByLabel('Password').waitFor();
    await shoot(page, 'portal', size, 'sign-in');
    await signIn(page);
    for (const [name, hash = name] of PORTAL) {
      await portalPage(page, hash);
      await shoot(page, 'portal', size, name);
    }
    await page.context().close();
    console.log(`${size}: ${SITE.length} website and ${PORTAL.length + 1} portal pictures`);
  }
  await browser.close();
};

run().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
