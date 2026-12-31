/** Phase 3 workflows from the first request to the last step, against the running functions. */
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9299';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9399';
const PROJECT = 'demo-wild-safari';
process.env.GCLOUD_PROJECT = PROJECT;
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = admin.firestore();
const { publishDue } = require('../../functions/content');
const { runDaily, runHourly } = require('../../functions/lib/automation');
const { today, addDays, instant } = require('../../functions/lib/dates');

const PKG = 'package-kenya-big-five';
const tokens = {};
let ip = 0;
const call = async (name, data, as) => {
  const res = await fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/${name}`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `192.0.2.${++ip}`, ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, body: JSON.stringify({ data }),
  });
  const body = await res.json();
  return body.error ? { error: body.error.status, message: body.error.message } : body.result;
};
const save = (as, type, data, id) => call('saveRecord', { type, data, ...(id ? { id } : {}) }, as);
const ok = async (promise) => { const result = await promise; assert.equal(result.error, undefined, result.message); return result; };
const refused = async (promise, status, pattern) => { const result = await promise; assert.equal(result.error, status, JSON.stringify(result)); if (pattern) assert.match(result.message, pattern); };
const read = async (path) => (await db.doc(path).get()).data();
const all = async (name) => (await db.collection(name).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const until = async (check, what) => {
  for (let i = 0; i < 100; i++) { const value = await check(); if (value) return value; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`Timed out waiting for ${what}`);
};
const PEOPLE = { boss: { admin: true }, manager: { roles: ['manager'] }, sales: { roles: ['sales'] }, ops: { roles: ['operations'] }, buyer: { roles: ['suppliers'] }, editor: { roles: ['content'] }, writer: { roles: ['marketing'] }, alice: null, bob: null };

before(async () => {
  const auth = 'http://127.0.0.1:9299';
  await fetch(`${auth}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  for (const [uid, claims] of Object.entries(PEOPLE)) {
    const email = `${uid}@example.test`;
    await admin.auth().createUser({ uid, email, password: 'emulator-only', emailVerified: true });
    if (claims) await admin.auth().setCustomUserClaims(uid, claims);
    const res = await fetch(`${auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'emulator-only', returnSecureToken: true }) });
    tokens[uid] = (await res.json()).idToken;
  }
});
after(() => db.terminate());
beforeEach(async () => {
  await fetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await db.doc(`packages/${PKG}`).set({
    title: 'Kenya Big Five Safari', slug: 'kenya-big-five', location: 'Masai Mara', description: 'Five days.', priceFrom: 1500, durationDays: 5, maxGuests: 6, isActive: true, heroImage: '/assets/images/lion-pride.jpg', images: ['/assets/images/lion-pride.jpg'],
    extras: [{ name: 'Balloon flight', priceUsd: 450, per: 'person', description: '' }], capacity: 6, unavailable: [{ from: '2027-04-01', to: '2027-04-30', note: '' }],
  });
  for (const [uid, claims] of Object.entries(PEOPLE)) if (claims) await db.doc(`staff/${uid}`).set({ name: uid, email: `${uid}@example.test`, admin: Boolean(claims.admin), roles: claims.roles || [], active: true });
});

const request = (over = {}) => ({ type: 'booking', packageId: PKG, startDate: '2027-10-01', guests: 2, roomType: 'lodge', name: 'Test Traveller', email: 'traveller@example.test', phone: '+254700000021', specialRequests: '', termsAccepted: true, ...over });
const book = async (over, as) => { const r = await ok(call('createBooking', request(over), as)); const [bookingId, key] = r.trip.split('.'); return { ...r, bookingId, key }; };

test('extras are added by the server, and closed or full dates are refused', async () => {
  const { totalPrice, bookingId } = await book({ extras: ['Balloon flight'] });
  assert.equal(totalPrice, 3900);
  await refused(call('createBooking', request({ extras: ['Free upgrade'] })), 'INVALID_ARGUMENT', /no longer offered/);
  await refused(call('createBooking', request({ startDate: '2027-04-10' })), 'INVALID_ARGUMENT');
  await until(async () => (await read(`bookings/${bookingId}`)).customerId, 'the customer link'); // the trigger writes to the same booking
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));
  await refused(call('createBooking', request({ guests: 5, email: 'other@example.test' })), 'INVALID_ARGUMENT');
  const second = await book({ guests: 4, email: 'other@example.test' });
  const third = await book({ guests: 3, email: 'third@example.test' });
  await ok(call('updateBooking', { bookingId: second.bookingId, status: 'confirmed' }, 'sales'));
  await refused(call('updateBooking', { bookingId: third.bookingId, status: 'confirmed' }, 'sales'), 'FAILED_PRECONDITION');
});

test('a quote is sent, accepted by the customer, confirmed and prepared', async () => {
  const { bookingId, key } = await book({ type: 'quote' });
  const lead = await until(() => read(`leads/booking_${bookingId}`), 'the lead');
  assert.ok(lead.customerId);
  await until(async () => (await read(`bookings/${bookingId}`)).customerId, 'the customer link');
  const page = (extra = {}) => call('getTrip', { bookingId, key, ...extra });
  await refused(page({ key: 'wrong' }), 'NOT_FOUND');
  await refused(call('getTrip', { bookingId }, 'bob'), 'NOT_FOUND');
  assert.equal((await ok(page())).can.answerQuote, false);

  const quote = { bookingId, totalPrice: 2750, validUntil: addDays(today(), 7), message: 'As discussed.' };
  await refused(call('sendQuote', quote, 'ops'), 'PERMISSION_DENIED');
  await refused(call('sendQuote', { ...quote, validUntil: '2020-01-01' }, 'sales'), 'INVALID_ARGUMENT');
  const sent = await ok(call('sendQuote', quote, 'sales'));
  assert.equal(sent.email, 'not_configured');
  assert.ok(sent.link.endsWith(`/trip.html#${bookingId}.${key}`));
  assert.equal((await read(`leads/booking_${bookingId}`)).stage, 'proposal');
  await refused(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'), 'FAILED_PRECONDITION', /not accepted/);

  const answer = (data) => call('updateTrip', { bookingId, key, ...data });
  await refused(answer({ action: 'accept_quote', total: 1, termsAccepted: true }), 'FAILED_PRECONDITION', /changed/);
  await refused(answer({ action: 'accept_quote', total: 2750 }), 'INVALID_ARGUMENT');
  await ok(answer({ action: 'accept_quote', total: 2750, termsAccepted: true }));
  await refused(answer({ action: 'accept_quote', total: 2750, termsAccepted: true }), 'FAILED_PRECONDITION');
  assert.equal((await read(`bookings/${bookingId}`)).status, 'pending', 'accepting a quote is not a confirmation');
  assert.equal((await read(`tasks/quote_answer_${bookingId}_1`)).status, 'open');
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));

  await refused(call('updateBooking', { bookingId, status: 'cancelled', tripInfo: { pickupTime: '6' } }, 'ops'), 'PERMISSION_DENIED');
  await ok(call('updateBooking', { bookingId, tripInfo: { meetingPoint: 'Hotel lobby', pickupTime: '06:00' } }, 'ops'));
  await refused(answer({ action: 'save_travellers', travellers: { people: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] } }), 'INVALID_ARGUMENT', /2 travellers/);
  await ok(answer({ action: 'save_travellers', travellers: { people: [{ name: 'A', needs: 'Vegetarian' }], emergencyName: 'E' } }));
  const trip = await ok(page());
  assert.equal(trip.tripInfo.meetingPoint, 'Hotel lobby');
  assert.equal(trip.travellers.people[0].needs, 'Vegetarian');
  assert.deepEqual(trip.history.map((h) => h.type), ['received', 'quote_sent', 'quote_accepted', 'confirmed']);
  assert.ok(!/ownerUid|actorUid|customerId/.test(JSON.stringify(trip)));
  assert.equal((await read(`bookings/${bookingId}`)).travellers, undefined, 'health details stay out of the booking');
});

test('customers ask for changes; staff agree or decline, and suppliers are checked again', async () => {
  const { bookingId, key } = await book({}, 'alice');
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));
  assert.equal((await ok(call('getTrip', { bookingId }, 'alice'))).can.ask, true, 'owners need no key');
  const ask = (data) => call('updateTrip', { bookingId, key, ...data });
  await ok(ask({ action: 'ask_change', message: 'One more person please', guests: 3 }));
  await refused(ask({ action: 'ask_cancel' }), 'FAILED_PRECONDITION', /last request/);
  await db.doc('bookingServices/s').set({ bookingId, supplierId: 'x', status: 'confirmed' });
  await refused(call('amendBooking', { bookingId, guests: 7, reason: 'Group grew' }, 'sales'), 'INVALID_ARGUMENT');
  const amended = await ok(call('amendBooking', { bookingId, guests: 3, reason: 'Added one traveller' }, 'sales'));
  assert.equal(amended.totalPrice, 4500);
  assert.equal((await read(`bookings/${bookingId}`)).changeRequest.status, 'approved');
  assert.equal((await all('tasks')).filter((t) => t.type === 'recheck_suppliers').length, 1);
  await ok(ask({ action: 'ask_cancel', message: 'Plans changed' }));
  await refused(call('declineRequest', { bookingId, answer: '' }, 'sales'), 'INVALID_ARGUMENT');
  await ok(call('declineRequest', { bookingId, answer: 'Please call us first.' }, 'sales'));
  assert.equal((await ok(call('getTrip', { bookingId, key }))).request.answer, 'Please call us first.');
  await ok(ask({ action: 'ask_cancel' }));
  await ok(call('updateBooking', { bookingId, status: 'cancelled', reason: 'Customer asked' }, 'sales'));
  assert.equal((await read(`bookings/${bookingId}`)).changeRequest.status, 'approved');
  await refused(ask({ action: 'ask_change', message: 'Wait, no' }), 'FAILED_PRECONDITION');
});

test('duplicates merge into one customer, who is recognised by either address', async () => {
  const keep = (await ok(save('sales', 'customers', { name: 'Ann Test', email: 'ann@example.test', tags: ['family'] }))).id;
  const gone = (await ok(save('sales', 'customers', { name: 'Anne Test', email: 'anne@example.test', phone: '+254700000031', marketingConsent: true }))).id;
  const lead = (await ok(save('sales', 'leads', { title: 'Trip', customerId: gone }))).id;
  await refused(call('mergeCustomers', { keepId: keep, removeId: gone }, 'sales'), 'PERMISSION_DENIED');
  await refused(call('mergeCustomers', { keepId: keep, removeId: keep }, 'manager'), 'INVALID_ARGUMENT');
  assert.equal((await ok(call('mergeCustomers', { keepId: keep, removeId: gone }, 'manager'))).moved.leads, 1);
  const customer = await read(`customers/${keep}`);
  assert.deepEqual([customer.phone, customer.otherEmails, customer.marketingConsent], ['+254700000031', ['anne@example.test'], false]);
  assert.equal((await read(`leads/${lead}`)).customerId, keep);
  assert.equal((await read(`customerMerges/${gone}`)).removed.name, 'Anne Test');
  await ok(call('sendContactInquiry', { name: 'Anne', email: 'anne@example.test', subject: 'custom', message: 'Another question from me.' }));
  await until(async () => (await all('leads')).length === 2, 'the new lead');
  assert.equal((await all('customers')).length, 1);
});

test('exports need a role and a reason, and are logged', async () => {
  await ok(save('sales', 'customers', { name: 'Ann Test', email: 'ann@example.test' }));
  await refused(call('exportRecords', { kind: 'customers', reason: 'Quarterly report' }, 'sales'), 'PERMISSION_DENIED');
  // Bookings carry the same contact details, so they are held to the same rule.
  for (const role of ['sales', 'operations', 'marketer']) await refused(call('exportRecords', { kind: 'bookings', reason: 'Quarterly report' }, role), 'PERMISSION_DENIED');
  await refused(call('exportRecords', { kind: 'customers', reason: '' }, 'manager'), 'INVALID_ARGUMENT');
  await refused(call('exportRecords', { kind: 'auditLogs', reason: 'Curious' }, 'boss'), 'INVALID_ARGUMENT');
  assert.equal((await ok(call('exportRecords', { kind: 'customers', reason: 'Quarterly report' }, 'manager'))).rows[0][0], 'Ann Test');
  const log = (await all('auditLogs')).find((l) => l.action === 'data.export');
  assert.deepEqual(log.details, { rows: 1, reason: 'Quarterly report' });
  await ok(call('exportRecords', { kind: 'bookings', reason: 'Accounts for December' }, 'manager'));
  assert.ok((await all('auditLogs')).some((l) => l.action === 'data.export' && l.target === 'bookings' && l.actorUid === 'manager'));
});

test('erasing a customer removes the person and keeps an anonymous booking', async () => {
  const { bookingId, key } = await book({ specialRequests: 'Wheelchair access' }, 'alice');
  const { customerId } = await until(async () => { const b = await read(`bookings/${bookingId}`); return b.customerId && b; }, 'the customer link');
  await ok(call('careMessage', { customerId, mode: 'record', direction: 'in', body: 'Private words' }, 'sales'));
  const erase = (confirmName, as = 'boss') => call('eraseCustomer', { customerId, confirmName }, as);
  await refused(erase('Test Traveller', 'manager'), 'PERMISSION_DENIED');
  await refused(erase('Wrong'), 'INVALID_ARGUMENT');
  await refused(erase('Test Traveller'), 'FAILED_PRECONDITION', /WST-/);
  await ok(call('updateBooking', { bookingId, status: 'cancelled' }, 'sales'));
  await until(async () => (await read(`leads/booking_${bookingId}`)).stage === 'lost', 'the lead to close');
  assert.equal((await ok(erase('Test Traveller'))).hasAccount, true);
  await new Promise((r) => setTimeout(r, 1500)); // time for triggers to undo it, if they would
  const left = JSON.stringify([await all('bookings'), await all('customers'), await all('leads'), await all('interactions'), await all('conversations'), await all('auditLogs'), await all('tasks')]);
  for (const trace of ['Test Traveller', 'traveller@example.test', '254700000021', 'Wheelchair', 'Private words']) assert.ok(!left.includes(trace), trace);
  assert.equal((await read(`bookings/${bookingId}`)).totalPrice, 3000);
  await refused(call('getTrip', { bookingId, key }), 'NOT_FOUND');
});

test('website content: draft, review, approval, publication and recovery', async () => {
  await ok(save('boss', 'automationSettings', { contentApproval: true }));
  const act = (as, action, data = {}) => call('contentAction', { type: 'packages', id: PKG, action, ...data }, as);
  await refused(save('editor', 'packages', { priceFrom: 1600 }, PKG), 'FAILED_PRECONDITION', /approval/);
  await refused(act('writer', 'save', { data: { priceFrom: 1600 } }), 'PERMISSION_DENIED');
  await refused(act('editor', 'save', { data: { rating: 5 } }), 'INVALID_ARGUMENT');
  await ok(act('editor', 'save', { data: { priceFrom: 1600, itinerary: Array.from({ length: 6 }, (_, i) => ({ title: `Day ${i + 1}`, description: '' })) } }));
  assert.equal((await read(`packages/${PKG}`)).priceFrom, 1500, 'visitors still see the old price');
  await refused(act('editor', 'submit'), 'INVALID_ARGUMENT', /6 days/);
  await ok(act('editor', 'save', { data: { itinerary: [] } }));
  await ok(act('editor', 'submit'));
  assert.ok((await all('notifications')).some((n) => n.uid === 'manager'));
  await refused(act('editor', 'publish'), 'FAILED_PRECONDITION', /approval/);
  await refused(act('manager', 'return', { note: '' }), 'INVALID_ARGUMENT');
  await ok(act('manager', 'return', { note: 'Check the price' }));
  await ok(act('editor', 'submit'));
  await ok(act('manager', 'publish'));
  assert.equal((await read(`packages/${PKG}`)).priceFrom, 1600);
  assert.equal((await all('contentDrafts')).length, 0);
  assert.equal((await all('contentRevisions'))[0].data.priceFrom, 1500);

  await ok(call('deleteRecord', { collection: 'packages', id: PKG }, 'boss'));
  const removed = (await all('contentRevisions')).find((r) => r.deleted);
  await refused(call('restoreContent', { revisionId: removed.id }, 'editor'), 'PERMISSION_DENIED');
  await ok(call('restoreContent', { revisionId: removed.id }, 'boss'));
  const back = await read(`packages/${PKG}`);
  assert.deepEqual([back.priceFrom, back.slug, back.isActive], [1600, 'kenya-big-five', false]);
});

test('scheduled content is published at its hour, or returned with the reason', async () => {
  const { id } = await ok(save('editor', 'faqs', { question: 'When?', answer: 'Any time.' }));
  const act = (action, data = {}) => call('contentAction', { type: 'faqs', id, action, ...data }, 'editor');
  await refused(act('schedule', { date: '2020-01-01', hour: 9 }), 'INVALID_ARGUMENT', /future/);
  await ok(act('schedule', { date: '2027-06-01', hour: 9 }));
  assert.deepEqual(await publishDue(instant('2027-06-01', 9) - 1000), { published: 0, failed: 0 });
  assert.equal((await read(`faqs/${id}`)).status, 'draft');
  assert.deepEqual(await publishDue(instant('2027-06-01', 9)), { published: 1, failed: 0 });
  assert.equal((await read(`faqs/${id}`)).status, 'published');
  await db.doc(`contentDrafts/faqs_${id}`).set({ type: 'faqs', recordId: id, label: 'When?', data: { answer: '' }, state: 'scheduled', publishAt: new Date(0), scheduledBy: 'editor' });
  assert.deepEqual(await publishDue(), { published: 0, failed: 1 });
  assert.match((await read(`contentDrafts/faqs_${id}`)).note, /Write the answer/);
  assert.ok((await all('notifications')).some((n) => n.uid === 'editor'));
});

test('team profiles need consent and offers need conditions', async () => {
  await refused(save('editor', 'teamProfiles', { name: 'P', jobTitle: 'Guide', status: 'published' }), 'INVALID_ARGUMENT', /agree/);
  await refused(save('editor', 'offers', { title: 'O', summary: 'S', status: 'published' }), 'INVALID_ARGUMENT', /conditions/);
});

test('shared links carry a title and photo, for published content only', async () => {
  const url = (path) => fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/share/${path}`, { redirect: 'manual' });
  await db.doc(`packages/${PKG}`).update({ title: 'Safari <script>' });
  const html = await (await url('safari/kenya-big-five')).text();
  assert.match(html, /og:title" content="Safari &lt;script&gt;/);
  assert.match(html, /og:image" content="https:\/\//);
  await db.doc(`packages/${PKG}`).update({ isActive: false });
  for (const path of ['safari/kenya-big-five', 'safari/none', 'users/alice', '__proto__/x']) assert.equal((await url(path)).status, 302, path);
});

const PDF = Buffer.from('%PDF-1.4 test').toString('base64');
test('a supplier is asked for papers, sends them privately, and a person checks them', async () => {
  const { id } = await ok(save('buyer', 'suppliers', { name: 'Test Guides', type: 'guide', email: 'guides@example.test' }));
  await refused(call('supplierContact', { supplierId: id, kind: 'information', body: 'Please send your licence.' }, 'sales'), 'PERMISSION_DENIED');
  await ok(call('supplierContact', { supplierId: id, kind: 'note', body: 'Met at a fair.' }, 'buyer'));
  await refused(call('supplierContact', { supplierId: id, kind: 'contact', body: 'Called.' }, 'buyer'), 'INVALID_ARGUMENT');
  const { link, email } = await ok(call('supplierContact', { supplierId: id, kind: 'information', body: 'Please send your licence.' }, 'buyer'));
  assert.equal(email, 'not_configured');
  const [supplierId, key] = link.split('#')[1].split('.');
  const page = await ok(call('getSupplierRequest', { supplierId, key }));
  assert.equal(page.message, 'Please send your licence.');
  assert.ok(!JSON.stringify(page).includes('fair'));
  await refused(call('getSupplierRequest', { supplierId, key: 'x' }), 'NOT_FOUND');
  const send = (file) => call('answerSupplierRequest', { supplierId, key, files: [{ kind: 'licence', name: '../../licence.pdf', contentType: 'application/pdf', data: PDF, ...file }] });
  await refused(send({ data: Buffer.from('<html>').toString('base64') }), 'INVALID_ARGUMENT');
  await refused(send({ contentType: 'text/html' }), 'INVALID_ARGUMENT');
  await ok(send());
  await refused(send(), 'FAILED_PRECONDITION');
  const [document] = await all('supplierDocuments');
  assert.match(document.path, new RegExp(`^supplier-docs/${id}/[0-9]+-0-[A-Za-z0-9._-]+$`));
  assert.equal(document.status, 'received');
  assert.equal((await all('tasks')).filter((t) => t.type === 'supplier_answer').length, 1);
  const review = (data) => call('reviewSupplierDocument', { documentId: document.id, ...data }, 'buyer');
  await refused(review({ status: 'accepted' }), 'INVALID_ARGUMENT', /expiry/);
  await refused(review({ status: 'refused' }), 'INVALID_ARGUMENT');
  await ok(review({ status: 'accepted', expiryDate: '2099-01-01' }));
  assert.equal((await read(`suppliers/${id}`)).licenceExpiry, '2099-01-01');
  assert.equal((await read(`suppliers/${id}`)).status, 'prospect', 'a document never approves a supplier');
  await refused(call('addSupplierDocument', { supplierId: id, kind: 'other', path: 'supplier-docs/another/x.pdf', fileName: 'x.pdf' }, 'buyer'), 'INVALID_ARGUMENT');
});

test('busy, closed and full suppliers are refused', async () => {
  const active = { status: 'active', unavailable: [{ from: '2027-05-01', to: '2027-05-10', note: '' }] };
  await db.doc('suppliers/driver').set({ name: 'Driver', type: 'driver', ...active });
  await db.doc('suppliers/camp').set({ name: 'Camp', type: 'camp', capacity: 5, ...active });
  for (const [id, guests] of [['b1', 3], ['b2', 3]]) await db.doc(`bookings/${id}`).set({ reference: id, status: 'confirmed', guests, customer: { name: 'X' } });
  const service = (supplierId, bookingId, startDate = '2027-06-01') => save('ops', 'bookingServices', { supplierId, bookingId, startDate, endDate: addDays(startDate, 2) });
  await refused(service('driver', 'b1', '2027-05-09'), 'FAILED_PRECONDITION', /not available/);
  for (const supplier of ['driver', 'camp']) {
    const [first, second] = [await ok(service(supplier, 'b1')), await ok(service(supplier, 'b2'))];
    await ok(save('ops', 'bookingServices', { status: 'confirmed' }, first.id));
    await refused(save('ops', 'bookingServices', { status: 'confirmed' }, second.id), 'FAILED_PRECONDITION', supplier === 'camp' ? /room for 5/ : /already confirmed/);
  }
});

test('care: private notes, approved templates and escalation', async () => {
  const { id } = await ok(save('sales', 'customers', { name: 'Ann Test', phone: '+254700000041' }));
  const { conversationId } = await ok(call('careMessage', { customerId: id, mode: 'record', direction: 'in', body: 'Hello?' }, 'sales'));
  await ok(call('careMessage', { customerId: id, mode: 'note', body: 'Difficult case' }, 'sales'));
  assert.equal((await read(`conversations/${conversationId}`)).status, 'waiting_staff', 'a note is not a reply');
  await refused(save('sales', 'conversations', { escalated: true }, conversationId), 'INVALID_ARGUMENT', /manager/);
  await ok(save('sales', 'conversations', { escalated: true, escalationNote: 'Refund question' }, conversationId));
  assert.ok((await all('notifications')).some((n) => n.uid === 'manager'));
  const template = (await ok(save('sales', 'messageTemplates', { name: 'Hi', channel: 'whatsapp', category: 'greeting', body: 'Hello' }))).id;
  await refused(save('sales', 'messageTemplates', { approved: true }, template), 'PERMISSION_DENIED');
  await ok(save('manager', 'messageTemplates', { approved: true }, template));
  await ok(save('sales', 'messageTemplates', { body: 'Hello there' }, template));
  assert.equal((await read(`messageTemplates/${template}`)).approved, false);
});

test('managers run every team but cannot change access, settings or delete', async () => {
  for (const [type, data] of Object.entries({ customers: { name: 'M', email: 'm@example.test' }, suppliers: { name: 'M', type: 'other' }, faqs: { question: 'Q' } })) await ok(save('manager', type, data));
  await refused(save('manager', 'automationSettings', { enabled: false }), 'PERMISSION_DENIED');
  for (const name of ['setStaffAccess', 'setAdminRole', 'deleteRecord', 'runAutomation', 'eraseCustomer']) await refused(call(name, {}, 'manager'), 'PERMISSION_DENIED');
  await refused(save('ops', 'customers', { name: 'O', email: 'o@example.test' }), 'PERMISSION_DENIED');
  await ok(save('ops', 'tasks', { title: 'Check vehicle', area: 'operations', assigneeUid: 'ops' }));
});

test('the hourly schedule works once a day, retries only what failed, and respects pauses', async () => {
  const at = (hour) => instant('2027-03-01', hour);
  await db.doc('leads/l').set({ title: 'L', stage: 'contacted', nextFollowUp: '2027-03-01', updatedAt: new Date(at(0)) });
  const hourly = (hour, publish = async () => ({ published: 0, failed: 0 })) => runHourly(db, { publishDue: publish, now: at(hour) });
  assert.equal((await hourly(5)).skipped, 'too_early');
  const [a, b] = await Promise.all([hourly(6), hourly(6)]);
  assert.equal([a, b].filter((r) => r.skipped === 'done').length, 1, 'two schedulers do the work once');
  assert.equal((await hourly(7)).skipped, 'done');
  assert.equal((await all('tasks')).length, 1);

  await db.doc('automationRuns/daily_2027-03-01').update({ state: 'failed', failedRules: ['lead_follow_up'], attempts: 1 });
  const retry = await hourly(8);
  assert.deepEqual(retry.rules, { lead_follow_up: 0 });
  const run = await read('automationRuns/daily_2027-03-01');
  assert.deepEqual([run.state, run.attempts], ['done', 2]);
  await db.doc('automationRuns/daily_2027-03-01').update({ state: 'failed', attempts: 3 });
  assert.equal((await hourly(9)).skipped, 'done', 'it stops after three attempts');

  await db.collection('tasks').get().then((s) => Promise.all(s.docs.map((d) => d.ref.delete())));
  await db.doc('settings/automation').set({ pausedRules: ['lead_follow_up', 'scheduled_content'] });
  assert.equal((await hourly(10)).content, 'paused');
  const manual = await runDaily(db, { trigger: 'manual', now: at(10) });
  assert.equal(manual.tasksCreated, 0);
  assert.ok(manual.pausedRules.includes('lead_follow_up'));
});

// ---- Found in the acceptance review of 30 December 2026

test('review: erasing reaches merged profiles, corrected addresses, tasks and notices', async () => {
  const make = async (name, email, phone) => (await ok(save('sales', 'customers', { name, email, notes: `${name} note`, ...(phone ? { phone } : {}) }))).id;
  const [a, b, c] = [await make('Secret One', 'one@example.test'), await make('Secret Two', 'two@example.test'), await make('Kept Person', 'three@example.test', '+254700000051')];
  const { id: chore } = await ok(save('sales', 'tasks', { title: 'Call Secret One', area: 'sales', relatedType: 'customers', relatedId: a }));
  await ok(call('sendContactInquiry', { name: 'Kept Person', email: 'three@example.test', subject: 'custom', message: 'My secret question here.' }));
  await until(async () => (await all('leads')).length === 1, 'the lead');
  await ok(save('sales', 'customers', { email: 'corrected@example.test' }, c));
  await db.doc('bookings/flat').set({ status: 'completed', name: 'Secret One', email: 'one@example.test', phone: '1' });
  const { conversationId } = await ok(call('careMessage', { customerId: c, mode: 'record', direction: 'in', body: 'Secret words' }, 'sales'));
  await ok(save('sales', 'conversations', { escalated: true, escalationNote: 'Secret reason' }, conversationId));
  assert.ok(!JSON.stringify(await all('auditLogs')).includes('254700000051'), 'no phone number in the activity log');
  await ok(call('mergeCustomers', { keepId: b, removeId: a }, 'manager'));
  assert.equal((await read(`tasks/${chore}`)).relatedId, b);
  await ok(call('mergeCustomers', { keepId: c, removeId: b }, 'manager'));
  await ok(call('eraseCustomer', { customerId: c, confirmName: 'Kept Person' }, 'boss'));
  await new Promise((r) => setTimeout(r, 1500));
  const names = ['customers', 'customerMerges', 'leads', 'inquiries', 'tasks', 'interactions', 'conversations', 'notifications', 'bookings', 'auditLogs'];
  const left = JSON.stringify(await Promise.all(names.map(all)));
  for (const trace of ['Secret', 'Kept Person', 'one@example', 'two@example', 'three@example', 'corrected@example', '254700000051']) assert.ok(!left.includes(trace), trace);

  const [d, e] = [await make('Fourth', 'four@example.test'), await make('Fifth', 'five@example.test')];
  await ok(call('mergeCustomers', { keepId: e, removeId: d }, 'manager'));
  await ok(call('deleteRecord', { collection: 'customers', id: e }, 'boss'));
  assert.equal((await all('customerMerges')).length, 0, 'deleting removes merged copies too');
});

test('review: an interrupted merge can be finished, and consent stays with its address', async () => {
  const keep = (await ok(save('sales', 'customers', { name: 'Phone Only', phone: '+254700000061', marketingConsent: true }))).id;
  const gone = (await ok(save('sales', 'customers', { name: 'Mail Only', email: 'mail@example.test' }))).id;
  const { id: lead } = await ok(save('sales', 'leads', { title: 'Trip', customerId: gone }));
  await ok(call('mergeCustomers', { keepId: keep, removeId: gone }, 'manager'));
  assert.deepEqual([(await read(`customers/${keep}`)).email, (await read(`customers/${keep}`)).marketingConsent], ['mail@example.test', false]);
  // The state after a crash between removing the profile and moving its records.
  await db.doc(`customerMerges/${gone}`).update({ finished: false });
  await db.doc(`leads/${lead}`).update({ customerId: gone });
  assert.equal((await ok(call('mergeCustomers', { keepId: keep, removeId: gone }, 'manager'))).moved.leads, 1);
  assert.equal((await read(`leads/${lead}`)).customerId, keep);
  await refused(call('mergeCustomers', { keepId: keep, removeId: gone }, 'manager'), 'NOT_FOUND');
  await db.doc(`customers/${keep}`).update({ otherEmails: ['old@example.test'] });
  await refused(save('sales', 'customers', { name: 'Again', email: 'old@example.test' }), 'FAILED_PRECONDITION', /already has/);
});

test('review: a shared phone never mixes two customers', async () => {
  const phone = '+254700000071';
  await db.doc('customers/first').set({ name: 'First', email: 'first@example.test', phone, phoneDigits: '254700000071' });
  await db.doc('customers/second').set({ name: 'Second', email: 'second@example.test', phone, phoneDigits: '254700000071' });
  const say = (customerId, over = {}) => call('careMessage', { customerId, mode: 'record', direction: 'in', body: 'Hello', ...over }, 'sales');
  const { conversationId } = await ok(say('first'));
  await refused(say('second'), 'FAILED_PRECONDITION', /another customer/);
  await refused(say('second', { conversationId }), 'INVALID_ARGUMENT');
  await db.doc('conversations/wa_254700000072').set({ channel: 'whatsapp', phoneDigits: '254700000072', customerId: 'first', status: 'waiting_staff', lastInboundAt: null });
  assert.equal((await ok(say('first', { conversationId: 'wa_254700000072' }))).conversationId, 'wa_254700000072', 'the answer goes to the number they wrote from');
});

test('review: the price a customer accepts is the price that is confirmed', async () => {
  const { bookingId, key } = await book({ type: 'quote' });
  await until(async () => (await read(`bookings/${bookingId}`)).customerId, 'the customer link');
  const send = (totalPrice) => call('sendQuote', { bookingId, totalPrice, validUntil: addDays(today(), 5) }, 'sales');
  await ok(send(2750));
  await refused(call('updateBooking', { bookingId, totalPrice: 5000 }, 'sales'), 'FAILED_PRECONDITION', /new quote/);
  // Each version is followed up, and the earlier reminder closes when a new quote goes out.
  const late = Date.now() + 4 * 86400000;
  await runDaily(db, { trigger: 'manual', now: late });
  await ok(send(2600));
  await runDaily(db, { trigger: 'manual', now: late });
  const chase = (await all('tasks')).filter((t) => t.type === 'quote_follow_up');
  assert.deepEqual(chase.map((t) => t.status).sort(), ['done', 'open']);
  await ok(call('updateTrip', { bookingId, key, action: 'accept_quote', total: 2600, termsAccepted: true }));
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));
  assert.equal((await read(`bookings/${bookingId}`)).totalPrice, 2600);
  await until(async () => (await all('tasks')).every((t) => !t.type?.startsWith('quote_') || t.status === 'done'), 'the quote tasks to close');
});

test('review: moving and cancelling a trip updates its lead, suppliers and tasks', async () => {
  const { bookingId } = await book();
  await until(async () => (await all('leads')).length === 1, 'the lead');
  await ok(call('updateBooking', { bookingId, status: 'confirmed' }, 'sales'));
  await until(async () => (await all('leads'))[0].stage === 'won', 'the lead to be won');
  await db.doc('bookingServices/s').set({ bookingId, supplierId: 'x', status: 'confirmed', guests: 2 });
  const prepare = (date) => runDaily(db, { trigger: 'manual', now: instant(date, 10) });
  await prepare('2027-09-25');
  await ok(call('amendBooking', { bookingId, startDate: '2028-02-01', guests: 3, reason: 'Moved to February' }, 'sales'));
  const [lead] = await all('leads');
  assert.deepEqual([lead.valueUsd, lead.travelDate, lead.guests], [4500, '2028-02-01', 3]);
  assert.equal((await read('bookingServices/s')).guests, 3);
  await prepare('2028-01-25');
  const trips = async () => (await all('tasks')).filter((t) => t.type === 'pre_trip').map((t) => t.status).sort();
  assert.deepEqual(await trips(), ['done', 'open'], 'the new date is prepared too');
  await ok(call('updateBooking', { bookingId, status: 'cancelled' }, 'sales'));
  assert.equal((await all('tasks')).filter((t) => t.type === 'release_suppliers' && t.status === 'open').length, 1);
  await until(async () => (await trips()).every((s) => s === 'done'), 'the preparation task to close');
});

test('review: a private link can be replaced, and health details end with the trip', async () => {
  const { bookingId, key } = await book();
  await ok(call('updateTrip', { bookingId, key, action: 'save_travellers', travellers: { people: [{ name: 'P', ageGroup: 'adult', nationality: '', needs: 'Nut allergy' }], emergencyName: '', emergencyPhone: '', arrival: '' } }));
  await refused(call('tripLink', { bookingId, replace: true }, 'ops'), 'PERMISSION_DENIED');
  const fresh = (await ok(call('tripLink', { bookingId, replace: true }, 'sales'))).link.split('.').pop();
  await refused(call('getTrip', { bookingId, key }), 'NOT_FOUND');
  assert.match(JSON.stringify(await ok(call('getTrip', { bookingId, key: fresh }))), /Nut allergy/);
  await db.doc(`bookings/${bookingId}`).update({ status: 'completed', startDate: '2026-01-01' });
  assert.doesNotMatch(JSON.stringify(await ok(call('getTrip', { bookingId, key: fresh }))), /Nut allergy/);
  assert.ok((await all('auditLogs')).some((l) => l.action === 'booking.link_replaced'));
});

test('review: suppliers with papers that end too soon are refused, and their list is exported with a reason', async () => {
  const cleared = { registration: true, licence: true, insurance: true, references: true, agreement: true, ratesAgreed: true };
  await db.doc('suppliers/g').set({ name: 'Guide', type: 'guide', status: 'active', checks: cleared, email: 'g@example.test', licenceExpiry: '2099-01-01', insuranceExpiry: '2027-06-02' });
  await db.doc('bookings/b').set({ reference: 'B', status: 'confirmed', guests: 2 });
  const service = (startDate, endDate) => save('ops', 'bookingServices', { supplierId: 'g', bookingId: 'b', startDate, endDate });
  await refused(service('2027-06-01', '2027-06-03'), 'FAILED_PRECONDITION', /insurance ends/);
  await ok(service('2027-06-01', '2027-06-02'));
  await refused(save('buyer', 'suppliers', { insuranceExpiry: null }, 'g'), 'INVALID_ARGUMENT', /expiry date/);
  await refused(call('exportRecords', { kind: 'suppliers', reason: '' }, 'buyer'), 'INVALID_ARGUMENT');
  await refused(call('exportRecords', { kind: 'suppliers', reason: 'Contact list' }, 'writer'), 'PERMISSION_DENIED');
  assert.equal((await ok(call('exportRecords', { kind: 'suppliers', reason: 'Contact list' }, 'ops'))).rows[0][0], 'Guide');
});

test('review: people are told about work they are given, and writers do not approve their own text', async () => {
  await db.doc('staff/lead2').set({ name: 'L', roles: ['marketing_lead'], active: true, admin: false });
  await ok(save('writer', 'campaigns', { name: 'C', objective: 'awareness', startDate: '2027-05-01', endDate: '2027-06-01' }));
  const [campaign] = await all('campaigns');
  const { id } = await ok(save('manager', 'contentItems', { title: 'Post', campaignId: campaign.id, channel: 'instagram', scheduledDate: '2027-05-03', caption: 'Text', ownerUid: 'writer', copyUid: 'manager' }));
  const told = (await all('notifications')).filter((n) => n.uid === 'writer');
  assert.deepEqual(told.map((n) => n.title), ['You are now owner: Post']);
  await ok(save('writer', 'contentItems', { status: 'in_review' }, id));
  await refused(save('manager', 'contentItems', { status: 'approved' }, id), 'FAILED_PRECONDITION', /Someone else/);
});
