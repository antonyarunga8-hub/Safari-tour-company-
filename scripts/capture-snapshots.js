/**
 * Saves JPEG pictures of the website and staff portal to assets/screenshots, one folder per area.
 * File names end in the size: crm/customers-mobile.jpg
 *
 *   npm run snapshots
 *
 * To retake a few website pages, set SNAPSHOT_PAGES to part of their name, for example state-.
 * Emulators only. Content is the real catalogue and starter drafts. People and bookings are the
 * accounts from scripts/seed-data.js and records made here, all named "Demo ...".
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const sharp = require('sharp');
const setup = require('../tests/e2e/setup');

const BASE = 'http://127.0.0.1:5200';
const OUT = path.join(__dirname, '..', 'assets', 'screenshots');
const SIZES = { desktop: { width: 1366, height: 850 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const taken = [];

/** folder, name, address, title */
const SITE = [
  ['public', 'homepage', '/', 'Home'], ['public', 'packages', '/packages.html', 'Packages'], ['public', 'package-detail', '/package-detail.html?slug=kenya-big-five', 'Safari page with extras'],
  ['public', 'destinations', '/destinations.html', 'Destinations'], ['public', 'destination', '/destination.html?slug=amboseli', 'One destination'], ['public', 'gallery', '/gallery.html', 'Gallery'],
  ['public', 'reviews', '/reviews.html', 'Reviews'], ['public', 'about', '/about.html', 'About'], ['public', 'contact', '/contact.html', 'Contact'], ['public', 'faq', '/faq.html', 'Questions and answers'],
  ['public', 'partners', '/partners.html', 'Work with us'], ['public', 'privacy', '/privacy.html', 'Privacy policy'], ['public', 'terms', '/terms.html', 'Booking terms'],
  ['public', 'login', '/login.html', 'Log in'], ['public', 'signup', '/signup.html', 'Sign up'],
  ['public', 'state-page-not-found', '/404.html', 'Unknown page'], ['public', 'state-safari-not-found', '/package-detail.html?slug=none', 'Unknown safari'], ['public', 'state-no-results', '/packages.html?q=polar+bear', 'Search without results'],
];
const PORTAL = [
  ['administration', 'dashboard', 'dashboard', 'Dashboard'], ['administration', 'tasks', 'tasks', 'Tasks'], ['administration', 'notifications', 'notifications', 'Notifications'], ['administration', 'reports', 'reports', 'Reports'], ['administration', 'team', 'team', 'Team and roles'],
  ['administration', 'emails', 'emails', 'Email delivery'], ['administration', 'payments', 'payments', 'Payment records and refunds'],
  ['administration', 'automation', 'automation', 'Automation'], ['administration', 'activity', 'activity', 'Activity log'], ['administration', 'settings', 'settings', 'Settings'],
  ['booking', 'staff-bookings', 'bookings', 'Bookings and quotes'], ['booking', 'staff-quote-accepted', 'bookings/demo-quote', 'Quote accepted, ready to confirm'], ['booking', 'staff-change-request', 'bookings/demo-trip', 'Confirmed trip with a change request'],
  ['crm', 'inquiries', 'inquiries', 'Inquiries'], ['crm', 'leads', 'leads', 'Leads'], ['crm', 'customers', 'customers', 'Customers and duplicates'], ['crm', 'customer-detail', 'customers/demo-c1', 'Customer profile'],
  ['whatsapp', 'conversations', 'care', 'Conversations'], ['whatsapp', 'conversation', 'care/wa_254700000001', 'Conversation passed to a manager'],
  ['suppliers', 'suppliers', 'suppliers', 'Suppliers'], ['suppliers', 'supplier-onboarding', 'suppliers/demo-supplier', 'Onboarding, documents and history'], ['suppliers', 'supplier-new', 'suppliers/new', 'New supplier'],
  ['cms', 'packages', 'packages', 'Packages'], ['cms', 'package-draft', 'packages/package-kenya-big-five', 'Package with unpublished changes'], ['cms', 'destinations', 'destinations', 'Destinations'], ['cms', 'pages', 'pages', 'Pages'],
  ['cms', 'page-editor', 'pages/about', 'Page editor'], ['cms', 'gallery', 'gallery', 'Gallery'], ['cms', 'questions', 'faqs', 'Questions'], ['cms', 'team-profiles', 'people', 'Team profiles (empty)'], ['cms', 'offers', 'offers', 'Offers (empty)'],
  ['cms', 'media-library', 'media', 'Media library'], ['cms', 'publishing', 'publishing', 'Drafts and reviews'], ['cms', 'reviews', 'reviews', 'Reviews'],
  ['marketing', 'calendar', 'calendar', 'Eight-week calendar'], ['marketing', 'campaigns', 'campaigns', 'Campaigns and channels'], ['marketing', 'department', 'department', 'Department'],
];

const shoot = async (page, folder, size, name, title, fullPage) => {
  fs.mkdirSync(path.join(OUT, folder), { recursive: true });
  // Scroll through first so that lazy photos load.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => { setTimeout(r, 60); }); }
    window.scrollTo(0, 0);
    await Promise.race([new Promise((r) => { setTimeout(r, 8000); }), Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = r; i.onerror = r; })))]);
  });
  await page.waitForTimeout(500);
  // Full colour detail keeps small text sharp.
  await sharp(await page.screenshot({ fullPage })).jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(path.join(OUT, folder, `${name}-${size}.jpg`));
  taken.push({ folder, size, name, title });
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
  if (await page.getByText(/could not be loaded|Unavailable|no longer exists/).count()) throw new Error(`${hash} shows a load error`);
};

/** Demo records for screens that would otherwise be empty. They exist only in the emulator. */
const addDemoRecords = async () => {
  const admin = require('firebase-admin');
  if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-wild-safari' });
  const db = admin.firestore();
  const at = (daysAgo) => admin.firestore.Timestamp.fromMillis(Date.now() - daysAgo * 86400000);
  const set = (where, data) => db.doc(where).set(data, { merge: true });
  const customer = { name: 'Demo Customer', email: 'customer@example.test', phone: '+254 700 000 000' };
  const base = { packageId: 'package-kenya-big-five', packageTitle: 'Kenya Big Five Safari', customer, customerId: 'demo-c1', roomType: 'lodge', currency: 'USD', specialRequests: '', notifications: { customer: 'not_configured' }, userId: 'demo-customer' };
  await set('packages/package-kenya-big-five', { extras: [{ name: 'Demo extra: picnic lunch', priceUsd: 25, per: 'person', description: 'Example only' }], capacity: 12 });
  await set('contentDrafts/packages_package-kenya-big-five', { type: 'packages', recordId: 'package-kenya-big-five', label: 'Kenya Big Five Safari', live: true, state: 'in_review', data: { description: 'Demo draft text waiting for review.' }, note: '', submittedBy: 'demo-content', updatedBy: 'demo-content', updatedAt: at(0) });
  await set('customers/demo-c1', { ...customer, emailKey: customer.email, phoneDigits: '254700000000', country: 'Kenya', tags: ['demo'], source: 'website', notes: 'Demo record', ownerUid: 'demo-sales', createdAt: at(20), updatedAt: at(2) });
  await set('customers/demo-c2', { name: 'Demo Customer', email: '', phone: '+254 700 000 001', phoneDigits: '254700000001', country: '', tags: ['demo'], source: 'phone', notes: '', createdAt: at(5), updatedAt: at(5) });
  await set('bookings/demo-quote', { ...base, type: 'quote', reference: 'WST-DEMO-QUOTE', guests: 4, startDate: '2027-07-10', endDate: '2027-07-14', travelDates: '2027-07-10 to 2027-07-14', totalPrice: 6200, status: 'pending', ownerUid: 'demo-sales', createdAt: at(3),
    quote: { total: 6200, message: 'Demo quote used only for this picture.', validUntil: '2027-06-01', status: 'accepted', version: 1, acceptedBy: 'customer', sentAt: at(2), answeredAt: at(1) },
    history: [{ type: 'received', at: at(3), by: 'customer' }, { type: 'quote_sent', at: at(2), by: 'staff', total: 6200 }, { type: 'quote_accepted', at: at(1), by: 'customer' }] });
  await set('bookings/demo-open-quote', { ...base, type: 'quote', reference: 'WST-DEMO-OPEN', guests: 2, startDate: '2027-08-10', endDate: '2027-08-14', travelDates: '2027-08-10 to 2027-08-14', totalPrice: 3300, status: 'pending', createdAt: at(2),
    quote: { total: 3300, message: 'Demo quote used only for this picture.', validUntil: '2027-07-01', status: 'sent', version: 1, sentAt: at(1) }, history: [{ type: 'received', at: at(2), by: 'customer' }, { type: 'quote_sent', at: at(1), by: 'staff', total: 3300 }] });
  await set('bookings/demo-trip', { ...base, type: 'booking', reference: 'WST-DEMO-TRIP', guests: 2, startDate: '2027-06-10', endDate: '2027-06-14', travelDates: '2027-06-10 to 2027-06-14', totalPrice: 3000, status: 'confirmed', ownerUid: 'demo-sales', createdAt: at(9), travellersAt: at(4),
    tripInfo: { meetingPoint: 'Demo meeting point', pickupTime: '07:00', contactName: 'Demo Guide', contactPhone: '', accommodation: 'Demo lodge', notes: '' },
    changeRequest: { kind: 'change', message: 'Demo request: could we add one traveller?', guests: 3, status: 'open', number: 1, askedAt: at(1) },
    history: [{ type: 'received', at: at(9), by: 'customer' }, { type: 'confirmed', at: at(7), by: 'staff' }, { type: 'change_asked', at: at(1), by: 'customer' }] });
  await set('bookingTravellers/demo-trip', { people: [{ name: 'Demo Customer', ageGroup: 'adult', nationality: 'Kenyan', needs: 'Vegetarian' }], emergencyName: 'Demo Contact', emergencyPhone: '+254 700 000 009', arrival: '' });
  await set('settings/finance', { records: true });
  await set('payments/demo-payment', { bookingId: 'demo-trip', bookingReference: 'WST-DEMO-TRIP', method: 'bank', currency: 'USD', amount: 900, amountUsd: 900, reference: 'DEMO-1', key: 'bank:DEMO-1', receivedOn: '2026-12-01', note: 'Demo record', status: 'recorded', recordedBy: 'demo-sales', createdAt: at(6) });
  await set('refunds/demo-refund', { bookingId: 'demo-trip', bookingReference: 'WST-DEMO-TRIP', amountUsd: 100, reason: 'Demo reason', status: 'requested', requestedBy: 'demo-sales', createdAt: at(1) });
  await set('emails/demo-email', { to: 'customer@example.test', subject: 'Demo email', kind: 'booking_status', area: 'sales', state: 'failed', reason: 'Demo: address not found', attempts: 1, createdAt: at(1), updatedAt: at(1) });
  await set('conversations/wa_254700000001', { customerId: 'demo-c2', customerName: 'Demo Customer', channel: 'whatsapp', status: 'waiting_staff', priority: 'urgent', escalated: true, escalationNote: 'Demo question for a manager', assigneeUid: 'demo-sales', lastMessage: 'Demo message', lastMessageAt: at(0) });
  await set('conversations/wa_254700000001/messages/1', { direction: 'in', body: 'Demo message', delivery: 'recorded', sentAt: at(1) });
  await set('conversations/wa_254700000001/messages/2', { direction: 'internal', body: 'Demo staff note', delivery: 'note', sentAt: at(0), sentBy: 'demo-sales' });
  await set('suppliers/demo-supplier', { name: 'Demo Safari Vehicles', type: 'transport', status: 'under_review', contactName: 'Demo Person', email: 'supplier@example.test', phone: '+254 700 000 002', country: 'Kenya', location: 'Nairobi', operatingAreas: ['Masai Mara'], services: 'Demo record', checks: { registration: true }, checkLog: {}, createdAt: at(6), informationRequest: { message: 'Please send your licence.', status: 'open', askedAt: at(2), email: 'not_configured' } });
  await set('supplierDocuments/demo-doc', { supplierId: 'demo-supplier', kind: 'licence', path: 'supplier-docs/demo-supplier/demo.pdf', fileName: 'demo-licence.pdf', status: 'received', note: '', sentBy: 'supplier', createdAt: at(1) });
  await set('supplierEvents/demo-event', { supplierId: 'demo-supplier', kind: 'status', from: 'applied', to: 'under_review', by: 'demo-suppliers', createdAt: at(4) });
  await set('bookingServices/demo-service', { bookingId: 'demo-trip', bookingReference: 'WST-DEMO-TRIP', supplierId: 'demo-supplier', supplierName: 'Demo Safari Vehicles', supplierType: 'transport', status: 'requested', startDate: '2027-06-10', endDate: '2027-06-14', costUsd: 400, notes: 'Demo record', createdAt: at(1) });
  await set('contentRevisions/demo-version', { collection: 'packages', recordId: 'package-kenya-big-five', data: { description: 'Demo: an earlier text' }, savedAt: at(3), savedBy: 'demo-content' });
  await set('accessKeys/supplier_demo-supplier', { key: 'demo-key-for-pictures-only', createdAt: at(1) });
  return db;
};

/** Starts each function first. On a busy computer a cold start can fail or take a minute. An empty call without sign-in is refused, which proves that it answers. */
const wakeFunctions = async () => {
  for (const name of ['integrationStatus', 'syncCrm', 'importStarter', 'saveRecord', 'contentAction', 'runAutomation', 'getTrip', 'getSupplierRequest', 'createBooking']) {
    for (let attempt = 1; ; attempt++) {
      const reply = await fetch(`http://127.0.0.1:5201/demo-wild-safari/us-central1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"data":{}}' }).then((r) => r.json()).catch(() => null);
      if (reply && (reply.error || reply.result)) break;
      if (attempt === 6) throw new Error(`${name} does not start`);
      await new Promise((r) => { setTimeout(r, 5000); });
    }
  }
};

/** Uses the portal's own buttons to add the starter content. */
const prepare = async (page) => {
  await signIn(page);
  await portalPage(page, 'automation');
  await page.getByRole('button', { name: 'Bring in older requests' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Bring in' }).click();
  await page.getByText('Customers and leads are up to date.').waitFor();
  await portalPage(page, 'care');
  await page.getByRole('button', { name: /Templates/ }).click();
  await page.getByRole('button', { name: 'Add starter templates' }).click();
  await page.getByRole('button', { name: 'First reply', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Approve: First reply', exact: true }).click();
  await page.getByText('Template approved.').waitFor();
  await shoot(page, 'whatsapp', 'desktop', 'templates', 'Reply templates and approval', false);
  await portalPage(page, 'calendar');
  await page.getByRole('button', { name: 'Add 8-week plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add drafts' }).click();
  await page.getByText('The plan was added as drafts.').waitFor();
  await page.getByRole('region', { name: 'Week 1' }).getByRole('button').first().click();
  await page.getByRole('dialog').waitFor();
  await shoot(page, 'marketing', 'desktop', 'content-item', 'One content item', false);
  await portalPage(page, 'faqs');
  await page.getByRole('button', { name: 'Add current questions' }).click();
  await page.getByRole('button', { name: 'What should I pack?' }).waitFor();
  await portalPage(page, 'destinations');
  await page.getByRole('button', { name: 'Add starter drafts' }).click();
  for (const name of ['Masai Mara', 'Amboseli', 'Serengeti', 'Zanzibar', 'Volcanoes National Park']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Take offline' }).waitFor();
    await portalPage(page, 'destinations');
  }
  await portalPage(page, 'automation');
  await page.getByRole('button', { name: 'Run now' }).click();
  await page.getByText(/run by hand/).first().waitFor();
  // The same browser is signed in, so the website shows the draft.
  await page.goto(`${BASE}/package-detail.html?slug=kenya-big-five&preview=1`);
  await page.locator('#preview-bar').waitFor();
  await shoot(page, 'cms', 'desktop', 'preview', 'Draft previewed on the website', false);
};

/** Dialogs and parts of long windows. Nothing is exported or erased: the dialogs stay open and unanswered. */
const portalDetails = async (page) => {
  const part = async (folder, name, title, target) => { await target.scrollIntoViewIfNeeded(); await shoot(page, folder, 'desktop', name, title, false); };
  await portalPage(page, 'customers');
  await page.getByLabel('Search by name, email, phone, country or tag').fill('Kenya');
  await shoot(page, 'crm', 'desktop', 'customer-search', 'Customer search', false);
  await page.getByRole('button', { name: 'Export these' }).click();
  await shoot(page, 'crm', 'desktop', 'customer-export', 'Export needs a reason', false);
  await portalPage(page, 'customers/demo-c1');
  await part('crm', 'contact-history', 'Contact history and data tools', page.getByRole('button', { name: 'Erase on request' }));
  await page.getByRole('button', { name: 'Erase on request' }).click();
  await shoot(page, 'crm', 'desktop', 'customer-erase', 'Erasing a person on request', false);
  await portalPage(page, 'packages/package-kenya-big-five');
  await part('cms', 'version-history', 'Earlier versions', page.getByRole('heading', { name: 'Earlier versions' }));
  await portalPage(page, 'bookings/demo-trip');
  await part('suppliers', 'trip-suppliers', 'Suppliers for a trip', page.getByText('Demo Safari Vehicles (').first());
  await portalPage(page, 'suppliers/demo-supplier');
  await part('suppliers', 'supplier-documents', 'Document check', page.getByText('demo-licence.pdf').first());
};

/** Menu, dark colours and a sent message. */
const websiteDetails = async (page, size) => {
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1500);
  if (size !== 'desktop') {
    await page.locator('#hamburger').click();
    await page.waitForTimeout(500);
    await shoot(page, 'public', size, 'navigation-menu', 'Menu', false);
  } else {
    await shoot(page, 'public', size, 'homepage-top', 'Home, first screen', false);
    await page.goto(`${BASE}/package-detail.html?slug=kenya-big-five`);
    await page.locator('#start-booking-btn').waitFor();
    await shoot(page, 'public', size, 'package-detail-top', 'Safari page, first screen', false);
    await page.goto(`${BASE}/`);
    // Small screens have no button for dark colours.
    await page.locator('#theme-toggle').click();
    await shoot(page, 'public', size, 'homepage-dark', 'Home in dark colours', false);
    await page.locator('#theme-toggle').click();
  }
  await page.goto(`${BASE}/contact.html`);
  const form = page.locator('#contact-form');
  await form.getByLabel('Name').first().fill('Demo Visitor');
  await form.locator('#inquiry-email').fill(`message-${size}@example.test`);
  await form.locator('#inquiry-subject').selectOption({ index: 1 });
  await form.locator('#inquiry-message').fill('Demo message used only for this picture.');
  await form.getByRole('button', { name: 'Send Message' }).click();
  await page.getByText('Message received.').waitFor();
  // Without scrolling first: the confirmation fades after a few seconds.
  await sharp(await page.screenshot()).jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(path.join(OUT, 'public', `enquiry-sent-${size}.jpg`));
  taken.push({ folder: 'public', size, name: 'enquiry-sent', title: 'Message sent' });
};

/** Steps of a real request, taken as a visitor and as the signed-in demo customer. */
const customerJourney = async (page, size) => {
  const step = (name, title, fullPage = false) => shoot(page, 'booking', size, name, title, fullPage);
  await page.goto(`${BASE}/package-detail.html?slug=kenya-big-five`);
  await page.locator('#start-booking-btn').click();
  await page.locator('#btn-next').click();
  await step('request-1-date-error', 'Request: missing date');
  await page.locator('#start-date').fill('2027-09-10');
  await page.locator('#btn-next').click();
  await step('request-2-travellers', 'Request: travellers and extras');
  await page.locator('#btn-next').click();
  await page.locator('#contact-name').fill('Demo Visitor');
  await page.locator('#contact-email').fill(`visitor-${size}@example.test`);
  await page.locator('#contact-phone').fill('+254 700 000 010');
  await page.locator('#btn-next').click();
  await step('request-3-summary', 'Request: summary');
  await page.locator('#terms-agree').check();
  await page.locator('#btn-submit').click();
  await page.locator('#booking-done-view .booking-reference').waitFor();
  await step('request-4-received', 'Request received, not confirmed');
  await page.goto(`${BASE}/partner-documents.html#demo-supplier.demo-key-for-pictures-only`);
  await page.locator('#documents-form').waitFor();
  await shoot(page, 'suppliers', size, 'partner-documents', 'Supplier\'s private page', true);
  await page.goto(`${BASE}/login.html`);
  await page.locator('main input[type="email"]').fill('customer@example.test');
  await page.locator('main input[type="password"]').fill('emulator-only');
  await page.locator('main button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.includes('login'));
  await page.goto(`${BASE}/account.html`);
  await page.locator('.trip-card').first().waitFor();
  await step('customer-trips', 'Customer account', true);
  for (const [id, name, title] of [['demo-open-quote', 'customer-quote', 'Customer reads a quote'], ['demo-trip', 'customer-trip', 'Customer\'s confirmed trip']]) {
    await page.goto('about:blank');
    await page.goto(`${BASE}/trip.html#${id}`);
    await page.locator('#trip .trip-facts').first().waitFor();
    await step(name, title, true);
    if (size === 'desktop' && name === 'customer-quote') await step('customer-quote-top', 'Customer reads a quote, first screen');
  }
};

const writeIndex = () => {
  const names = { public: 'Website', booking: 'Booking journey', crm: 'Customers and leads', cms: 'Website content', suppliers: 'Suppliers', whatsapp: 'WhatsApp care', marketing: 'Marketing', administration: 'Portal and administration' };
  const lines = ['# Screenshots', '', `${taken.length} JPEG pictures taken on ${new Date().toISOString().slice(0, 10)} from this branch running on local emulators. **They do not show the live site.**`, '',
    `Sizes: ${Object.entries(SIZES).map(([k, v]) => `${k} ${v.width} px`).join(', ')}.`, '', 'Safaris, photos, destinations, questions, templates and the marketing plan are the real content. Every person, booking, supplier and message named "Demo" is a test record that exists only in the emulator. The portal marks them "Demo data".', '',
    'To take them again: `npm run snapshots`. It replaces this index.', ''];
  for (const [folder, heading] of Object.entries(names)) {
    lines.push(`## ${heading}`, '', '| Screen | Desktop | Tablet | Mobile |', '|---|---|---|---|');
    const rows = taken.filter((t) => t.folder === folder);
    for (const name of new Set(rows.map((t) => t.name))) {
      const own = rows.filter((t) => t.name === name);
      lines.push(`| ${own[0].title} | ${Object.keys(SIZES).map((size) => (own.some((t) => t.size === size) ? `[open](${folder}/${name}-${size}.jpg)` : 'Not taken')).join(' | ')} |`);
    }
    lines.push('');
  }
  fs.writeFileSync(path.join(OUT, 'README.md'), lines.join('\n'));
};

const run = async () => {
  await setup();
  if (!process.env.SNAPSHOT_PAGES) fs.rmSync(OUT, { recursive: true, force: true }); // So that no old picture stays behind.
  await addDemoRecords();
  if (!process.env.SNAPSHOT_PAGES) await wakeFunctions();
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
  const open = async (viewport) => {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    // The same local copy of the Firebase library as the tests, so a slow connection cannot stop the run.
    await context.route('https://www.gstatic.com/firebasejs/**', (route) => route.fulfill({ path: path.join(setup.SDK_CACHE, ...new URL(route.request().url()).pathname.split('/').slice(2)), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
    const page = await context.newPage();
    page.setDefaultTimeout(240000); // The first call of each function is slow on a busy computer.
    return page;
  };
  if (process.env.SNAPSHOT_PAGES) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const page = await open(viewport);
      for (const [folder, name, url, title] of SITE.filter((s) => s[1].includes(process.env.SNAPSHOT_PAGES))) {
        await page.goto(BASE + url);
        await page.waitForTimeout(1500);
        await shoot(page, folder, size, name, title, true);
      }
    }
    return browser.close();
  }
  const first = await open(SIZES.desktop);
  await prepare(first);
  await first.context().close();
  for (const [size, viewport] of Object.entries(SIZES)) {
    const visitor = await open(viewport);
    for (const [folder, name, url, title] of SITE) {
      await visitor.goto(BASE + url);
      await visitor.waitForTimeout(1500);
      await shoot(visitor, folder, size, name, title, true);
    }
    await websiteDetails(visitor, size);
    await customerJourney(visitor, size);
    await visitor.context().close();
    const staff = await open(viewport);
    await staff.goto(`${BASE}/admin/`);
    await staff.getByLabel('Password').waitFor();
    await shoot(staff, 'administration', size, 'sign-in', 'Staff sign-in', false);
    await signIn(staff);
    for (const [folder, name, hash, title] of PORTAL) {
      await portalPage(staff, hash);
      await shoot(staff, folder, size, name, title, false);
    }
    if (size === 'desktop') await portalDetails(staff);
    await staff.context().close();
    console.log(`${size}: done, ${taken.length} pictures so far`);
  }
  await browser.close();
  return writeIndex();
};

run().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
