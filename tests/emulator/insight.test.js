/** Visits, payment records, refunds and social posting. Facebook is a stand-in; the rest is the running system. */
const { test, beforeEach, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9299';
const PROJECT = 'demo-wild-safari';
process.env.GCLOUD_PROJECT = PROJECT;
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = admin.firestore();
const { countVisit, campaignReport } = require('../../functions/visits');
const pay = require('../../functions/payments');
const { publishSocial } = require('../../functions/social');
const { saveRecord } = require('../../functions/operations');
const { updateBooking } = require('../../functions/bookings');
const { eraseCustomer } = require('../../functions/customers');
const { applyPaymentEvent } = require('../../functions/lib/onlinePayments');
const { today, addDays } = require('../../functions/lib/dates');

const read = async (path) => (await db.doc(path).get()).data();
const all = async (name) => (await db.collection(name).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const as = (role, uid = role) => ({ uid, token: role === 'admin' ? { admin: true } : { roles: [role] } });
const run = (fn, data, role, uid) => fn.run({ data, auth: role ? as(role, uid) : undefined, rawRequest: { headers: { 'user-agent': 'Mozilla/5.0' } } });
const refused = (promise, pattern) => assert.rejects(promise, (e) => { assert.match(`${e.code} ${e.message}`, pattern); return true; });
const realFetch = global.fetch;

beforeEach(async () => {
  await realFetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  for (const role of ['sales', 'manager']) await db.doc(`staff/${role}`).set({ name: role, roles: [role], active: true });
  await db.doc('bookings/b1').set({ reference: 'WS-1', status: 'confirmed', type: 'booking', totalPrice: 1000, startDate: addDays(today(), 40), customerId: 'c1', customer: { name: 'Ann', email: 'ann@example.test' } });
});
afterEach(() => {
  global.fetch = realFetch;
  for (const key of Object.keys(process.env)) if (key.startsWith('FACEBOOK_')) delete process.env[key];
});
after(() => db.terminate());

const totals = async () => (await all('visitStats')).reduce((sum, d) => { for (const [k, v] of Object.entries(d)) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v; return sum; }, {});
test('visits: counted only when switched on and agreed, and nothing personal is kept', async () => {
  const visit = { consent: true, page: 'home', first: true, source: 'google', device: 'phone' };
  assert.deepEqual(await run(countVisit, visit), { counted: false });
  await refused(run(saveRecord, { type: 'siteSettings', id: 'site', data: { visitorStats: true } }, 'marketing'), /permission-denied/);
  await run(saveRecord, { type: 'siteSettings', id: 'site', data: { visitorStats: true } }, 'admin');
  for (const bad of [{ consent: false }, { consent: 'yes' }, { page: 'trip' }, { page: '__proto__' }, { step: 'paid' }]) assert.deepEqual(await run(countVisit, { ...visit, ...bad }), { counted: false }, JSON.stringify(bad));
  assert.equal((await countVisit.run({ data: visit, rawRequest: { headers: { 'user-agent': 'Googlebot/2.1' } } })).counted, false);
  assert.equal((await all('visitStats')).length, 0);

  await db.doc('campaigns/autumn').set({ name: 'Autumn' });
  await db.doc('packages/package-big-five').set({ title: 'Big Five' });
  await run(countVisit, { ...visit, campaign: 'autumn' });
  await run(countVisit, { ...visit, first: false, page: 'package-detail', safari: 'big-five' });
  await run(countVisit, { ...visit, source: '<script>', campaign: 'invented', safari: 'x', page: 'package-detail' });
  await run(countVisit, { ...visit, step: 'request_sent' });
  assert.deepEqual(await totals(), { views: 3, visits: 2 });
  const stored = JSON.stringify(await all('visitStats'));
  assert.ok(!/script|invented|Mozilla|127\.0/.test(stored), stored);
  assert.match(stored, /"autumn":1/);
  assert.match(stored, /"big-five":1/);
});

test('campaign report: totals for a period, without customers', async () => {
  const at = (day) => admin.firestore.Timestamp.fromMillis(Date.parse(`${day}T12:00:00Z`));
  await db.doc('leads/a').set({ source: 'website_booking', campaign: 'x', channel: 'facebook', stage: 'won', valueUsd: 900, customerName: 'Ann', createdAt: at('2026-10-05') });
  await db.doc('leads/b').set({ source: 'website_inquiry', channel: 'google', stage: 'new', createdAt: at('2026-10-31') });
  await db.doc('leads/c').set({ source: 'phone', stage: 'new', createdAt: at('2026-10-10') });
  const report = await run(campaignReport, { from: '2026-10-01', to: '2026-10-31' }, 'marketing');
  assert.deepEqual(report.total, { leads: 2, tagged: 2, won: 1, wonUsd: 900 });
  assert.equal(report.channels.google.leads, 1);
  assert.ok(!JSON.stringify(report).includes('Ann'));
  assert.equal((await run(campaignReport, { from: '2026-10-06', to: '2026-10-31' }, 'marketing')).total.leads, 1);
  await refused(run(campaignReport, {}, 'sales'), /permission-denied/);
});

const payment = (over = {}) => ({ bookingId: 'b1', method: 'bank', currency: 'USD', amount: 600, reference: 'TX 1', receivedOn: today(), ...over });
const switchOn = () => run(saveRecord, { type: 'financeSettings', id: 'finance', data: { records: true } }, 'admin');
test('payment records: off by default, recorded once, corrected in the open', async () => {
  await refused(run(pay.recordPayment, payment(), 'sales'), /switched off/);
  await refused(run(saveRecord, { type: 'financeSettings', id: 'finance', data: { records: true } }, 'manager'), /permission-denied/);
  await switchOn();
  await refused(run(pay.recordPayment, payment(), 'marketing'), /permission-denied/);
  for (const [bad, pattern] of [[{ amount: -5 }, /more than zero/], [{ amount: 1.005 }, /two decimals/], [{ receivedOn: addDays(today(), 1) }, /today or earlier/], [{ reference: '' }, /Reference/], [{ currency: 'KES' }, /Value in USD/], [{ bookingId: 'none' }, /no longer exists/]]) await refused(run(pay.recordPayment, payment(bad), 'sales'), pattern);
  // Two people save the same bank line at the same moment.
  const both = await Promise.allSettled([run(pay.recordPayment, payment(), 'sales'), run(pay.recordPayment, payment({ reference: 'tx1' }), 'sales')]);
  assert.deepEqual(both.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  const [record] = await all('payments');
  assert.equal((await read('bookings/b1')).status, 'confirmed');
  await refused(run(pay.voidPayment, { id: record.id, reason: 'Typo' }, 'sales'), /permission-denied/);
  await run(pay.voidPayment, { id: record.id, reason: 'Wrong amount' }, 'manager');
  await run(pay.recordPayment, payment({ amount: 650 }), 'sales');
  assert.deepEqual((await all('payments')).map((p) => p.status).sort(), ['recorded', 'void']);
});

test('refunds: never more than received, approved by somebody else, recorded once', async () => {
  await switchOn();
  await run(pay.recordPayment, payment(), 'sales');
  const ask = (amountUsd, role = 'sales') => run(pay.refundAction, { action: 'request', bookingId: 'b1', amountUsd, reason: 'Trip cancelled' }, role);
  await refused(ask(600.01), /At most \$600/);
  const race = await Promise.allSettled([ask(400), ask(400)]);
  assert.deepEqual(race.map((r) => r.status).sort(), ['fulfilled', 'rejected'], 'two requests cannot promise more than was received');
  const { id } = race.find((r) => r.status === 'fulfilled').value;
  const sent = { action: 'paid', id, method: 'mpesa', currency: 'USD', amount: 400, reference: 'MP1', paidOn: today() };
  await refused(run(pay.refundAction, { action: 'approve', id }, 'sales'), /permission-denied/);
  await refused(run(pay.refundAction, sent, 'manager'), /already requested/);
  await run(pay.refundAction, { action: 'approve', id }, 'manager');
  const [entry] = await all('payments');
  await refused(run(pay.voidPayment, { id: entry.id, reason: 'Typo' }, 'manager'), /refunded or promised/);
  await refused(run(pay.refundAction, { ...sent, amount: 300 }, 'manager'), /approved refund is \$400/);
  await run(pay.refundAction, sent, 'manager');
  await refused(run(pay.refundAction, sent, 'manager'), /already paid/);
  const own = await ask(100, 'manager');
  await refused(run(pay.refundAction, { action: 'approve', id: own.id }, 'manager'), /Someone else/);
  await run(pay.refundAction, { action: 'approve', id: own.id }, 'manager', 'manager2');
  await refused(run(pay.refundAction, { ...sent, id: own.id, amount: 100 }, 'manager'), /already recorded/);
  assert.ok((await all('auditLogs')).filter((l) => l.action.startsWith('refund.')).length >= 5);

  const statement = await run(pay.reconcilePayments, { method: 'mpesa', currency: 'USD', from: today(), to: today(), rows: [{ reference: 'mp1', amount: -400 }, { reference: 'NEW', amount: 5 }] }, 'manager');
  assert.equal(statement.matched.length, 1);
  assert.equal(statement.onlyStatement[0].reference, 'NEW');
  await refused(run(pay.reconcilePayments, { method: 'mpesa', currency: 'USD', from: today(), to: today(), rows: [{ reference: 'x' }] }, 'manager'), /Line 1/);
});

test('cancelling a paid trip asks for a decision and refunds nothing by itself', async () => {
  await switchOn();
  await run(pay.recordPayment, payment({ note: 'Paid by her sister' }), 'sales');
  await run(updateBooking, { bookingId: 'b1', status: 'cancelled' }, 'sales');
  const task = await read('tasks/refund_b1');
  assert.match(task.details, /40 days before it starts\. \$600 was received/);
  assert.equal((await all('refunds')).length, 0);
  await db.doc('customers/c1').set({ name: 'Ann', email: 'ann@example.test' });
  await run(eraseCustomer, { customerId: 'c1', confirmName: 'Ann' }, 'admin');
  const [kept] = await all('payments');
  assert.deepEqual([kept.amountUsd, kept.note], [600, '']);
  await db.doc('bookings/b2').set({ reference: 'WS-2', status: 'pending', type: 'booking', startDate: addDays(today(), 40) });
  await run(updateBooking, { bookingId: 'b2', status: 'cancelled' }, 'sales');
  assert.equal(await read('tasks/refund_b2'), undefined);
});

test('online payment reports: once, exact, and never for an unknown payment', async () => {
  await db.doc('payments/demo_p1').set({ bookingId: 'b1', amount: 100, currency: 'USD', amountUsd: 100, status: 'pending' });
  await db.doc('payments/demo_p2').set({ bookingId: 'b1', amount: 100, currency: 'USD', amountUsd: 100, status: 'pending' });
  const event = (id, reference, over = {}) => applyPaymentEvent(db, 'demo', { id, reference, status: 'succeeded', amount: 100, currency: 'USD', ...over });
  assert.equal(await event('e0', 'nobody'), 'unknown');
  assert.equal(await event('e1', 'p1'), 'recorded');
  assert.equal(await event('e1', 'p1'), 'repeated');
  assert.equal(await event('e2', 'p1', { status: 'failed' }), 'ignored');
  assert.equal((await read('payments/demo_p1')).status, 'recorded');
  assert.equal(await event('e3', 'p2', { amount: 1 }), 'mismatch');
  assert.equal((await read('payments/demo_p2')).status, 'mismatch');
  assert.equal(await read('payments/demo_nobody'), undefined);
});

test('social: only approved content, only when connected, and never twice by itself', async () => {
  await db.doc('contentItems/i1').set({ title: 'Lions', channel: 'facebook', campaignId: 'autumn', caption: 'Look', hashtags: '#lions', linkPath: '/packages.html', imageUrl: '', status: 'in_review' });
  const post = (role = 'marketing_lead', extra = {}) => run(publishSocial, { id: 'i1', ...extra }, role);
  await refused(post('marketing'), /permission-denied/);
  await refused(post(), /switched off/);
  await run(saveRecord, { type: 'socialSettings', id: 'social', data: { posting: true } }, 'admin');
  await refused(post(), /Only approved/);
  await db.doc('contentItems/i1').update({ status: 'approved' });
  await refused(post(), /not connected/);
  Object.assign(process.env, { FACEBOOK_PAGE_ID: '12345', FACEBOOK_PAGE_TOKEN: 'emulator-only' });
  let calls = 0;
  global.fetch = async () => { calls++; throw new Error('timeout'); };
  assert.equal((await post()).result, 'unknown');
  assert.equal((await read('contentItems/i1')).status, 'approved');
  assert.ok((await all('tasks')).some((t) => /Check whether this was posted/.test(t.title)));
  await refused(post(), /no clear answer/);
  assert.equal(calls, 1);
  const before = (await read('contentItems/i1')).posting;
  await db.doc('contentItems/i1').update({ 'posting.state': 'sending', 'posting.at': admin.firestore.Timestamp.now() });
  await refused(post('marketing_lead', { notPosted: true }), /being posted right now/);
  await db.doc('contentItems/i1').update({ posting: before });
  let body;
  global.fetch = async (url, options) => { calls++; body = JSON.parse(options.body); return { ok: true, status: 200, json: async () => ({ id: '12345_1' }) }; };
  const race = await Promise.allSettled([post('marketing_lead', { notPosted: true }), post()]);
  assert.equal(race[0].status, 'fulfilled');
  assert.match(body.link, /utm_source=facebook&utm_medium=social&utm_campaign=autumn&utm_content=i1/);
  const item = await read('contentItems/i1');
  assert.deepEqual([item.status, item.publishedUrl, item.posting.state], ['published', 'https://www.facebook.com/12345_1', 'posted']);
  await refused(post('marketing_lead', { notPosted: true }), /Only approved/);
  assert.equal(calls, 2);
});
