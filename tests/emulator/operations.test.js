/** Business operations against the running functions: who may do what, and complete workflows. */
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9299';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9399';
const PROJECT = 'demo-wild-safari';
process.env.GCLOUD_PROJECT = PROJECT;
// The functions' own copy of the SDK, so the webhook and daily run can also be called in this process.
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = admin.firestore();
const operations = require('../../functions/operations');
const { runDaily } = require('../../functions/lib/automation');
const { today, addDays } = require('../../functions/lib/dates');

const PKG = 'package-kenya-big-five';
const tokens = {};
let ipCounter = 0;
const call = async (name, data, as, ip) => {
  const res = await fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip || `203.0.113.${++ipCounter}`, ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) },
    body: JSON.stringify({ data }),
  });
  const body = await res.json();
  return body.error ? { error: body.error.status, message: body.error.message, field: body.error.details && body.error.details.field } : body.result;
};
const save = (as, type, data, id) => call('saveRecord', { type, data, ...(id ? { id } : {}) }, as);
const ok = async (promise) => { const result = await promise; assert.equal(result.error, undefined, result.message); return result; };
const refused = async (promise, status, pattern) => { const result = await promise; assert.equal(result.error, status, JSON.stringify(result)); if (pattern) assert.match(result.message, pattern); return result; };
const read = async (path) => (await db.doc(path).get()).data();
const until = async (check, what) => {
  for (let i = 0; i < 100; i++) { const value = await check(); if (value) return value; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`Timed out waiting for ${what}`);
};
const auth = 'http://127.0.0.1:9299';
const PEOPLE = { boss: { admin: true }, sales: { roles: ['sales'] }, sales2: { roles: ['sales'] }, buyer: { roles: ['suppliers'] }, editor: { roles: ['content'] }, writer: { roles: ['marketing'] }, lead: { roles: ['marketing_lead'] }, alice: null };

before(async () => {
  await fetch(`${auth}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  for (const [uid, claims] of Object.entries(PEOPLE)) {
    const email = `${uid}@example.test`;
    await admin.auth().createUser({ uid, email, password: 'emulator-only', emailVerified: true });
    if (claims) await admin.auth().setCustomUserClaims(uid, claims);
    const res = await fetch(`${auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'emulator-only', returnSecureToken: true }),
    });
    tokens[uid] = (await res.json()).idToken;
  }
});
after(() => db.terminate());

beforeEach(async () => {
  await fetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await db.doc(`packages/${PKG}`).set({ title: 'Kenya Big Five Safari', priceFrom: 1500, durationDays: 5, maxGuests: 6, isActive: true });
  for (const [uid, claims] of Object.entries(PEOPLE)) {
    if (claims) await db.doc(`staff/${uid}`).set({ name: uid, email: `${uid}@example.test`, admin: Boolean(claims.admin), roles: claims.roles || [], active: true });
  }
});

const customer = (over = {}) => ({ name: 'Test Person', email: 'person@example.test', phone: '+254 700 000 001', ...over });
const supplier = (over = {}) => ({ name: 'Test Lodge', type: 'accommodation', ...over });

test('each role can only write its own records', async () => {
  const samples = {
    customers: customer(), suppliers: supplier(), destinations: { name: 'Test Place', country: 'Kenya' },
    campaigns: { name: 'Test Campaign', objective: 'leads', startDate: '2027-01-04', endDate: '2027-01-31' },
  };
  const allowed = { customers: ['sales'], suppliers: ['buyer'], destinations: ['editor'], campaigns: ['writer', 'lead'] };
  for (const [type, data] of Object.entries(samples)) {
    await refused(save(null, type, data), 'PERMISSION_DENIED');
    await refused(save('alice', type, data), 'PERMISSION_DENIED');
    for (const role of ['sales', 'buyer', 'editor', 'writer']) if (!allowed[type].includes(role)) await refused(save(role, type, data), 'PERMISSION_DENIED');
    assert.equal((await db.collection(type).get()).size, 0);
    await ok(save(allowed[type][0], type, data));
  }
  await refused(save('sales', 'siteSettings', { email: 'x@example.test' }), 'PERMISSION_DENIED');
  await refused(save('boss', 'staff', { admin: true }), 'INVALID_ARGUMENT');
  await refused(save('boss', '__proto__', {}), 'INVALID_ARGUMENT');
  await refused(call('deleteRecord', { collection: 'customers', id: 'x' }, 'sales'), 'PERMISSION_DENIED');
  for (const name of ['setStaffAccess', 'runAutomation', 'syncCrm']) await refused(call(name, {}, 'sales'), 'PERMISSION_DENIED');
  await refused(call('campaignReport', {}, 'sales'), 'PERMISSION_DENIED');
  const logs = (await db.collection('auditLogs').get()).docs.map((d) => d.data());
  assert.equal(logs.length, 4);
  assert.equal(logs.find((l) => l.action === 'customers.create').details.label, null, 'no customer names in the log');
});

test('a website inquiry becomes one customer, one lead and one task', async () => {
  const inquiry = { name: 'Asha Test', email: 'Asha@example.test', phone: '0700 000 009', subject: 'custom', message: 'We would like a family safari in July.', attribution: { campaign: 'plan-x' } };
  await ok(call('sendContactInquiry', inquiry));
  await ok(call('sendContactInquiry', { ...inquiry, message: 'One more question about children.' }));
  await until(async () => (await db.collection('tasks').get()).size === 2, 'both tasks');
  const customers = (await db.collection('customers').get()).docs;
  assert.equal(customers.length, 1);
  assert.equal(customers[0].data().email, 'asha@example.test');
  const leads = (await db.collection('leads').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  assert.equal(leads.length, 2);
  assert.equal(leads[0].campaign, 'plan-x');
  assert.equal((await db.collection('interactions').get()).size, 2);

  // Answering the customer moves the lead on and closes the reply task.
  await ok(call('logInteraction', { customerId: customers[0].id, leadId: leads[0].id, channel: 'phone', direction: 'out', summary: 'Called back.', nextFollowUp: '2027-02-01' }, 'sales'));
  const lead = await read(`leads/${leads[0].id}`);
  assert.equal(lead.stage, 'contacted');
  assert.equal(lead.nextFollowUp, '2027-02-01');
  assert.equal((await read(`tasks/reply_${leads[0].id}`)).status, 'done');
  await refused(call('logInteraction', { customerId: customers[0].id, channel: 'phone', direction: 'out', summary: 'x' }, 'buyer'), 'PERMISSION_DENIED');
  assert.deepEqual((await ok(call('campaignReport', {}, 'writer'))).report, { 'plan-x': { leads: 2, won: 0, wonUsd: 0 } });
});

test('a booking moves its lead when staff confirm it', async () => {
  const request = { type: 'booking', packageId: PKG, startDate: '2027-10-01', guests: 2, roomType: 'lodge', name: 'Ben Test', email: 'ben@example.test', phone: '+254700000002', specialRequests: '', termsAccepted: true };
  await ok(call('createBooking', request));
  const bookingId = (await db.collection('bookings').get()).docs[0].id;
  await until(() => read(`tasks/answer_booking_${bookingId}`), 'the task');
  assert.equal((await read(`leads/booking_${bookingId}`)).valueUsd, 3000);
  await refused(call('updateBooking', { bookingId, status: 'confirmed' }, 'buyer'), 'PERMISSION_DENIED');
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));
  await until(async () => (await read(`leads/booking_${bookingId}`)).stage === 'won', 'the lead');
  await until(async () => (await read(`tasks/answer_booking_${bookingId}`)).status === 'done', 'the task to close');
});

test('customers cannot be duplicated and links must be real', async () => {
  const { id } = await ok(save('sales', 'customers', customer()));
  await refused(save('sales', 'customers', customer({ email: 'PERSON@example.test', phone: '' })), 'FAILED_PRECONDITION', /already/);
  await refused(save('sales', 'customers', customer({ email: 'other@example.test', phone: '0700000001' })), 'FAILED_PRECONDITION', /Another customer/);
  await refused(save('sales', 'customers', { name: 'Nobody' }), 'INVALID_ARGUMENT');
  await refused(save('sales', 'leads', { title: 'L', customerId: 'missing' }), 'INVALID_ARGUMENT', /no longer exists/);
  await refused(save('sales', 'leads', { title: 'L', customerId: id, ownerUid: 'editor' }), 'INVALID_ARGUMENT', /not active on that team/);
  const lead = await ok(save('sales', 'leads', { title: 'L', customerId: id, ownerUid: 'sales2' }));
  await refused(save('sales', 'leads', { stage: 'lost' }, lead.id), 'INVALID_ARGUMENT', /why/);
  await ok(save('sales', 'leads', { stage: 'lost', lostReason: 'Chose other dates' }, lead.id));
  assert.ok((await read(`leads/${lead.id}`)).closedAt);
  await refused(save('sales', 'leads', { title: 'x' }, 'does-not-exist'), 'NOT_FOUND');

  await ok(call('deleteRecord', { collection: 'customers', id }, 'boss'));
  assert.equal((await db.collection('leads').get()).size, 0, 'personal records go with the customer');
});

test('supplier: application, checks, verification, activation and assignment', async () => {
  const form = { name: 'Mara Test Guides', type: 'guide', contactName: 'Joy Test', email: 'joy@example.test', phone: '+254700000003', country: 'Kenya', location: 'Narok', services: 'Walking and driving guide services.', consent: true };
  await refused(call('submitSupplierApplication', { ...form, consent: false }), 'INVALID_ARGUMENT');
  await refused(call('submitSupplierApplication', { ...form, website: 'spam' }), 'INVALID_ARGUMENT');
  await refused(call('submitSupplierApplication', { ...form, status: 'active' }), 'INVALID_ARGUMENT');
  await ok(call('submitSupplierApplication', form));
  await ok(call('submitSupplierApplication', { ...form, name: 'Changed by someone else' }));
  const docs = (await db.collection('suppliers').get()).docs;
  assert.equal(docs.length, 1);
  const { id } = docs[0];
  assert.equal(docs[0].data().name, 'Mara Test Guides');
  assert.equal(docs[0].data().status, 'applied');
  assert.deepEqual((await read(`suppliers/${id}`)).notifications, { applicant: 'not_configured', admin: 'not_configured' });
  assert.ok(await read(`tasks/review_supplier_${id}`));

  await refused(save('buyer', 'suppliers', { status: 'active' }, id), 'FAILED_PRECONDITION');
  await ok(save('buyer', 'suppliers', { status: 'under_review' }, id));
  await refused(save('buyer', 'suppliers', { status: 'verified' }, id), 'FAILED_PRECONDITION', /registration/);
  const checks = { registration: true, licence: true, insurance: true, references: true };
  await ok(save('buyer', 'suppliers', { checks }, id));
  await refused(save('buyer', 'suppliers', { status: 'verified' }, id), 'INVALID_ARGUMENT', /expiry/);
  await refused(save('buyer', 'suppliers', { status: 'verified', licenceExpiry: '2020-01-01', insuranceExpiry: '2099-01-01' }, id), 'INVALID_ARGUMENT', /expired/);
  await ok(save('buyer', 'suppliers', { status: 'verified', licenceExpiry: '2099-01-01', insuranceExpiry: '2099-01-01' }, id));
  assert.equal((await read(`suppliers/${id}`)).checkLog.licence.by, 'buyer');

  for (const b of ['b1', 'b2']) await db.doc(`bookings/${b}`).set({ reference: `WST-${b}`, status: 'confirmed', customer: { name: 'X' } });
  const service = (over) => ({ bookingId: 'b1', supplierId: id, startDate: '2027-05-01', endDate: '2027-05-05', ...over });
  await refused(save('sales', 'bookingServices', service()), 'FAILED_PRECONDITION', /active suppliers/);
  await refused(save('buyer', 'suppliers', { status: 'active' }, id), 'FAILED_PRECONDITION', /agreement/);
  await ok(save('buyer', 'suppliers', { status: 'active', checks: { ...checks, agreement: true, ratesAgreed: true } }, id));

  await refused(save('sales', 'bookingServices', service({ endDate: '2027-04-01' })), 'INVALID_ARGUMENT');
  const first = await ok(save('sales', 'bookingServices', service()));
  const second = await ok(save('sales', 'bookingServices', service({ bookingId: 'b2', startDate: '2027-05-05', endDate: '2027-05-07' })));
  await ok(save('buyer', 'bookingServices', { status: 'confirmed' }, first.id));
  await refused(save('buyer', 'bookingServices', { status: 'confirmed' }, second.id), 'FAILED_PRECONDITION', /already confirmed/);
  await refused(call('deleteRecord', { collection: 'suppliers', id }, 'boss'), 'FAILED_PRECONDITION', /Suspend/);
  await refused(save('buyer', 'suppliers', { status: 'suspended' }, id), 'INVALID_ARGUMENT', /reason/);
});

test('content needs a lead\'s approval, and new wording needs a new approval', async () => {
  const campaign = await ok(save('writer', 'campaigns', { name: 'C', objective: 'leads', startDate: '2027-01-04', endDate: '2027-01-31' }));
  const { id } = await ok(save('writer', 'contentItems', { title: 'Post', campaignId: campaign.id, channel: 'instagram', scheduledDate: '2027-01-05' }));
  await refused(save('writer', 'contentItems', { status: 'published' }, id), 'FAILED_PRECONDITION');
  await refused(save('writer', 'contentItems', { status: 'in_review' }, id), 'INVALID_ARGUMENT', /caption/);
  await ok(save('writer', 'contentItems', { caption: 'Hello', ownerUid: 'writer' }, id));
  await ok(save('writer', 'contentItems', { status: 'in_review' }, id));
  await refused(save('writer', 'contentItems', { status: 'approved' }, id), 'PERMISSION_DENIED');
  await refused(save('lead', 'contentItems', { status: 'changes_requested' }, id), 'INVALID_ARGUMENT', /change/);
  await ok(save('lead', 'contentItems', { status: 'approved' }, id));
  assert.equal((await read(`contentItems/${id}`)).approvedBy, 'lead');

  await ok(save('writer', 'contentItems', { caption: 'Different words' }, id));
  const edited = await read(`contentItems/${id}`);
  assert.equal(edited.status, 'draft');
  assert.equal(edited.approvedBy, null);

  await ok(save('lead', 'contentItems', { status: 'in_review' }, id));
  await refused(save('lead', 'contentItems', { status: 'approved' }, id), 'FAILED_PRECONDITION', /Someone else/);
  await ok(save('boss', 'contentItems', { status: 'approved' }, id));
  await refused(save('writer', 'contentItems', { status: 'published' }, id), 'INVALID_ARGUMENT', /address/);
  await refused(save('writer', 'contentItems', { metrics: { reach: 5 } }, id), 'FAILED_PRECONDITION');
  await ok(save('writer', 'contentItems', { status: 'published', publishedUrl: 'https://example.test/post' }, id));
  await ok(save('writer', 'contentItems', { metrics: { reach: 5 } }, id));
  await refused(save('writer', 'contentItems', { caption: 'Rewrite' }, id), 'FAILED_PRECONDITION');
  await refused(call('deleteRecord', { collection: 'campaigns', id: campaign.id }, 'boss'), 'FAILED_PRECONDITION');
});

test('starter content is added once and never overwrites', async () => {
  await refused(call('importStarter', { kind: 'marketing', startDate: '2099-01-05' }, 'sales'), 'PERMISSION_DENIED');
  await refused(call('importStarter', { kind: 'marketing', startDate: '2099-01-06' }, 'writer'), 'INVALID_ARGUMENT', /Monday/);
  await refused(call('importStarter', { kind: 'marketing', startDate: '2020-01-06' }, 'writer'), 'INVALID_ARGUMENT');
  assert.deepEqual(await call('importStarter', { kind: 'marketing', startDate: '2099-01-05' }, 'writer'), { added: 66, skipped: 0 });
  await ok(save('writer', 'contentItems', { title: 'Mine now' }, 'plan-2099-01-05-w1-instagram'));
  assert.deepEqual(await call('importStarter', { kind: 'marketing', startDate: '2099-01-05' }, 'writer'), { added: 0, skipped: 66 });
  assert.equal((await read('contentItems/plan-2099-01-05-w1-instagram')).title, 'Mine now');
  assert.equal((await ok(call('importStarter', { kind: 'templates' }, 'sales'))).added, 11);
});

test('pages keep their earlier versions and need content before publishing', async () => {
  await refused(save('editor', 'pages', { title: 'Travel Tips', status: 'published' }), 'INVALID_ARGUMENT');
  const { id } = await ok(save('editor', 'pages', { title: 'Travel Tips', body: 'First version' }));
  assert.equal(id, 'travel-tips');
  await ok(save('editor', 'pages', { body: 'Second version', status: 'published' }, id));
  const [revision] = (await db.collection('contentRevisions').get()).docs;
  assert.equal(revision.data().data.body, 'First version');
  await refused(save('editor', 'pages', { title: 'About' }), 'INVALID_ARGUMENT', /built-in/);
  await ok(save('editor', 'pages', { title: 'About us', seoTitle: 'About' }, 'about'));
  assert.equal((await read('pages/about')).builtIn, true);
  await refused(save('editor', 'pages', { title: 'x' }, 'not-a-page'), 'NOT_FOUND');
  await refused(save('editor', 'destinations', { name: 'Test', country: 'Kenya', status: 'published' }), 'INVALID_ARGUMENT', /summary/);

  await ok(save('editor', 'destinations', { name: 'Test Place', country: 'Kenya', status: 'published', summary: 'S', heroImage: '/assets/images/lion-pride.jpg' }));
  const map = await (await fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/sitemap`)).text();
  assert.match(map, /destination\.html\?slug=test-place/);
  assert.match(map, /page\.html\?slug=travel-tips/);
  assert.doesNotMatch(map, /page\.html\?slug=about/);
});

test('team access is changed by administrators only and takes effect in the token', async () => {
  await admin.auth().createUser({ uid: 'temp', email: 'temp@example.test', emailVerified: true });
  await admin.auth().createUser({ uid: 'unverified', email: 'unverified@example.test' });
  await refused(call('setStaffAccess', { email: 'temp@example.test', roles: ['sales'] }, 'lead'), 'PERMISSION_DENIED');
  await refused(call('setStaffAccess', { email: 'temp@example.test', roles: ['owner'] }, 'boss'), 'INVALID_ARGUMENT');
  await refused(call('setStaffAccess', { email: 'temp@example.test', roles: [] }, 'boss'), 'INVALID_ARGUMENT');
  await refused(call('setStaffAccess', { email: 'unverified@example.test', roles: ['sales'] }, 'boss'), 'FAILED_PRECONDITION');
  await refused(call('setStaffAccess', { email: 'boss@example.test', roles: ['sales'] }, 'boss'), 'FAILED_PRECONDITION', /your own/);
  await ok(call('setStaffAccess', { email: 'temp@example.test', name: 'Temp', roles: ['sales', 'content'] }, 'boss'));
  assert.deepEqual((await admin.auth().getUser('temp')).customClaims, { admin: false, roles: ['sales', 'content'] });
  await ok(call('setStaffAccess', { email: 'temp@example.test', active: false, roles: ['sales'] }, 'boss'));
  assert.deepEqual((await admin.auth().getUser('temp')).customClaims.roles, []);
  assert.equal((await read('staff/temp')).active, false);
  await admin.auth().deleteUser('temp');
  await admin.auth().deleteUser('unverified');
});

test('customer care records messages and never pretends to send', async () => {
  const { id } = await ok(save('sales', 'customers', customer()));
  await refused(call('careMessage', { customerId: id, mode: 'send', body: 'Hello' }, 'sales'), 'FAILED_PRECONDITION', /not connected/);
  assert.equal((await db.collection('conversations').get()).size, 0);
  await refused(call('careMessage', { customerId: id, mode: 'record', direction: 'in', body: 'Hi' }, 'writer'), 'PERMISSION_DENIED');
  const { conversationId } = await ok(call('careMessage', { customerId: id, mode: 'record', direction: 'in', body: 'Hi' }, 'sales'));
  assert.equal((await read(`conversations/${conversationId}`)).status, 'waiting_staff');
  await ok(call('careMessage', { customerId: id, mode: 'record', direction: 'out', body: 'Hello back' }, 'sales'));
  assert.equal((await read(`conversations/${conversationId}`)).status, 'waiting_customer');
  await ok(save('sales', 'conversations', { status: 'resolved', assigneeUid: 'sales2' }, conversationId));
  await refused(save('sales', 'conversations', { status: 'resolved' }), 'FAILED_PRECONDITION');
  assert.deepEqual(await call('integrationStatus', {}, 'sales'), { facebook: false, email: false, emailTracking: false, whatsappSend: false, whatsappReceive: false });
  assert.equal((await fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/whatsappWebhook`, { method: 'POST', body: '{}' })).status, 503);
});

const webhook = async (payload, { signature, method = 'POST', query = {} } = {}) => {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const valid = `sha256=${crypto.createHmac('sha256', process.env.WHATSAPP_APP_SECRET).update(rawBody).digest('hex')}`;
  const answer = { status: 0, body: '' };
  const res = { status(code) { answer.status = code; return res; }, type() { return res; }, send(body) { answer.body = body; return res; }, on() {}, setHeader() {}, getHeader() {} };
  await operations.whatsappWebhook({ method, query, rawBody, body: payload, headers: {}, get: () => (signature === undefined ? valid : signature) }, res);
  return answer;
};
const event = (value) => ({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111' }, ...value } }] }] });

test('with credentials, WhatsApp messages arrive once and replies go through Meta', async (t) => {
  Object.assign(process.env, { WHATSAPP_APP_SECRET: 's', WHATSAPP_VERIFY_TOKEN: 'v', WHATSAPP_ACCESS_TOKEN: 'a', WHATSAPP_PHONE_NUMBER_ID: '111' });
  t.after(() => Object.keys(process.env).filter((k) => k.startsWith('WHATSAPP_')).forEach((k) => delete process.env[k]));
  const message = event({ contacts: [{ wa_id: '254700000077', profile: { name: 'Wa Person' } }], messages: [{ id: 'wamid.A', from: '254700000077', timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: 'Is July good?' } }] });

  assert.equal((await webhook({}, { method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'v', 'hub.challenge': '42' } })).body, '42');
  assert.equal((await webhook(message, { signature: 'sha256=forged' })).status, 403);
  assert.equal((await db.collection('customers').get()).size, 0);
  assert.equal((await webhook(message)).status, 200);
  assert.equal((await webhook(message)).status, 200);
  const conversation = 'conversations/wa_254700000077';
  assert.equal((await db.collection(`${conversation}/messages`).get()).size, 1);
  assert.equal((await db.collection('leads').get()).size, 1);
  const { customerId } = await read(conversation);

  // Only Meta's address is replaced; everything else is real.
  const realFetch = global.fetch;
  t.after(() => { global.fetch = realFetch; });
  let answer = { ok: false, status: 400, json: async () => ({ error: { code: 1 } }) };
  let sentTo;
  global.fetch = (url, options) => { if (!String(url).startsWith('https://graph.facebook.com/')) return realFetch(url, options); sentTo = JSON.parse(options.body).to; return Promise.resolve(answer); };
  const reply = () => operations.careMessage.run({ data: { customerId, mode: 'send', body: 'July is good.' }, auth: { uid: 'sales', token: { roles: ['sales'] } }, rawRequest: {} });
  await assert.rejects(reply(), /Nothing was sent/);
  assert.deepEqual((await db.collection(`${conversation}/messages`).where('direction', '==', 'out').get()).docs.map((d) => d.data().delivery), ['failed'], 'kept, and marked as not sent');
  assert.equal((await read(conversation)).status, 'waiting_staff', 'the customer still waits');
  answer = { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.B' }] }) };
  assert.equal((await reply()).delivery, 'accepted');
  assert.equal(sentTo, '254700000077');
  await webhook(event({ statuses: [{ id: 'wamid.B', status: 'read' }] }));
  await webhook(event({ statuses: [{ id: 'wamid.B', status: 'delivered' }] }));
  const out = (await db.collection(`${conversation}/messages`).where('waMessageId', '==', 'wamid.B').get()).docs[0].data();
  assert.equal(out.delivery, 'read', 'late updates do not move it backwards');

  await db.doc(conversation).update({ lastInboundAt: new Date(Date.now() - 25 * 3600000) });
  await assert.rejects(reply(), /24 hours/);
});

test('the daily run creates each reminder once', async () => {
  const date = today();
  const old = new Date(Date.now() - 10 * 86400000);
  await db.doc('leads/due').set({ title: 'Due', stage: 'qualified', nextFollowUp: date, updatedAt: old, ownerUid: 'sales' });
  await db.doc('leads/quiet').set({ title: 'Quiet', stage: 'contacted', nextFollowUp: null, updatedAt: old });
  await db.doc('leads/closed').set({ title: 'Closed', stage: 'won', nextFollowUp: date, updatedAt: old });
  await db.doc('bookings/soon').set({ status: 'confirmed', reference: 'R1', startDate: addDays(date, 7), endDate: addDays(date, 9) });
  await db.doc('bookings/ended').set({ status: 'confirmed', reference: 'R2', startDate: addDays(date, -9), endDate: addDays(date, -2) });
  await db.doc('suppliers/s').set({ name: 'S', status: 'active', licenceExpiry: addDays(date, 10), insuranceExpiry: '2099-01-01' });
  await db.doc('contentItems/today').set({ title: 'Post', status: 'approved', scheduledDate: date });
  await db.doc('contentItems/late').set({ title: 'Late', status: 'draft', scheduledDate: addDays(date, 2) });
  await db.doc('conversations/c').set({ status: 'waiting_staff', lastMessageAt: old, followUpDate: null });

  const first = await runDaily(db, { trigger: 'schedule' });
  assert.deepEqual(first.failedRules, []);
  assert.equal(first.tasksCreated, 9, JSON.stringify(first.rules));
  assert.equal(first.rules.escalate_conversation, 1);
  assert.equal(first.summary.waitingConversations, 1);
  assert.equal((await read(`tasks/follow_up_due_${date}`)).assigneeUid, 'sales');
  assert.equal((await runDaily(db, { trigger: 'schedule' })).tasksCreated, 0);
  assert.equal(first.digestEmails.not_configured, 1, 'recorded as not sent');
  await db.doc('settings/automation').set({ enabled: false });
  assert.deepEqual(await runDaily(db, { trigger: 'schedule' }), { skipped: true });
  assert.equal((await ok(call('runAutomation', {}, 'boss'))).tasksCreated, 0);
});

test('older bookings and inquiries can be brought in, repeatedly, without new tasks', async () => {
  await db.doc('bookings/old').set({ status: 'completed', totalPrice: 900, packageTitle: 'Old trip', customer: { name: 'Old', email: 'old@example.test', phone: '' } });
  await until(() => read('leads/booking_old'), 'the trigger');
  for (const name of ['customers', 'leads', 'interactions']) for (const d of (await db.collection(name).get()).docs) await d.ref.delete();
  await ok(call('syncCrm', {}, 'boss'));
  await ok(call('syncCrm', {}, 'boss'));
  assert.equal((await db.collection('customers').get()).size, 1);
  assert.equal((await read('leads/booking_old')).stage, 'won');
  assert.equal((await db.collection('tasks').get()).size, 0);
});
