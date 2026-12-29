const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');

process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8280';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9299';
process.env.FIREBASE_STORAGE_EMULATOR_HOST = process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9399';
const admin = require('firebase-admin');

const PROJECT = 'demo-wild-safari';
const BUCKET = `${PROJECT}.appspot.com`;
admin.initializeApp({ projectId: PROJECT, storageBucket: BUCKET });
const db = admin.firestore();
const PKG = 'package-kenya-big-five';
const tokens = {};
let ipCounter = 0;

const call = async (name, data, { token, ip } = {}) => {
  const res = await fetch(`http://127.0.0.1:5201/${PROJECT}/us-central1/${name}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip || `198.51.100.${++ipCounter}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ data }),
  });
  const body = await res.json();
  return body.error ? { error: body.error.status, message: body.error.message, details: body.error.details } : body.result;
};

const until = async (check, what) => {
  for (let i = 0; i < 100; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${what}`);
};

const signIn = async (uid, email, claims) => {
  await admin.auth().createUser({ uid, email, password: 'emulator-only', emailVerified: true });
  if (claims) await admin.auth().setCustomUserClaims(uid, claims);
  const res = await fetch('http://127.0.0.1:9299/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'emulator-only', returnSecureToken: true }),
  });
  tokens[uid] = (await res.json()).idToken;
};

const clear = () => fetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });

before(async () => {
  await fetch(`http://127.0.0.1:9299/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  await signIn('boss', 'boss@example.test', { admin: true });
  await signIn('alice', 'alice@example.test');
});

beforeEach(async () => {
  await clear();
  await db.doc(`packages/${PKG}`).set({ title: 'Kenya Big Five Safari', priceFrom: 1500, durationDays: 5, maxGuests: 6, isActive: true });
});

const booking = (over = {}) => ({
  type: 'booking', packageId: PKG, startDate: '2027-10-01', guests: 2, roomType: 'lodge', name: 'Alice Wanjiru',
  email: 'alice@example.test', phone: '+254700000000', specialRequests: '', termsAccepted: true, ...over,
});
const allBookings = async () => (await db.collection('bookings').get()).docs;

test('createBooking stores a server-priced pending request', async () => {
  const result = await call('createBooking', booking({ totalPrice: 1, status: 'confirmed', userId: 'boss' }), { token: tokens.alice });
  assert.match(result.reference, /^WST-/);
  assert.equal(result.totalPrice, 3000);
  const [saved] = await allBookings();
  const data = saved.data();
  assert.equal(data.status, 'pending');
  assert.equal(data.totalPrice, 3000);
  assert.equal(data.userId, 'alice');
  assert.equal(data.travelDates, '2027-10-01 to 2027-10-05');
  const done = await until(async () => (await saved.ref.get()).data().notifications, 'notification status');
  assert.deepEqual(done, { customer: 'not_configured', admin: 'not_configured' });
});

test('guests can book without an account; quotes carry no price', async () => {
  await call('createBooking', booking({ type: 'quote', guests: 30 }));
  const [saved] = await allBookings();
  assert.equal(saved.data().userId, null);
  assert.equal(saved.data().totalPrice, null);
});

test('createBooking refuses bad input and unavailable safaris, storing nothing', async () => {
  assert.equal((await call('createBooking', booking({ email: 'x' }))).details.field, 'email');
  assert.equal((await call('createBooking', booking({ guests: 7 }))).details.field, 'guests');
  assert.equal((await call('createBooking', booking({ packageId: 'missing' }))).error, 'FAILED_PRECONDITION');
  await db.doc(`packages/${PKG}`).update({ isActive: false });
  assert.equal((await call('createBooking', booking())).error, 'FAILED_PRECONDITION');
  assert.equal((await allBookings()).length, 0);
});

test('identical submissions, even simultaneous, create one booking', async () => {
  const results = await Promise.all([1, 2, 3].map(() => call('createBooking', booking())));
  assert.equal(new Set(results.map((r) => r.reference)).size, 1);
  assert.equal((await allBookings()).length, 1);
});

test('rate limits apply per email and per address, and ignore a forged header', async () => {
  for (let i = 1; i <= 5; i++) assert.ok((await call('createBooking', booking({ guests: i }))).reference, `request ${i}`);
  assert.equal((await call('createBooking', booking({ guests: 6 }))).error, 'RESOURCE_EXHAUSTED');
  for (let i = 1; i <= 10; i++) {
    const r = await call('subscribeNewsletter', { email: `p${i}@example.test` }, { ip: `9.9.9.${i}, 203.0.113.7` });
    assert.ok(r.message, JSON.stringify(r));
  }
  assert.equal((await call('subscribeNewsletter', { email: 'p11@example.test' }, { ip: '8.8.8.8, 203.0.113.7' })).error, 'RESOURCE_EXHAUSTED');
});

test('sendContactInquiry stores a new inquiry and validates input', async () => {
  const ok = { name: 'Alice', email: 'alice@example.test', subject: 'custom', message: 'I would like a quote please.' };
  assert.ok((await call('sendContactInquiry', ok)).message);
  const docs = (await db.collection('inquiries').get()).docs;
  assert.equal(docs.length, 1);
  assert.equal(docs[0].data().status, 'new');
  assert.equal((await call('sendContactInquiry', { ...ok, message: '' })).details.field, 'message');
  assert.equal((await call('sendContactInquiry', { ...ok, website: 'spam' })).error, 'INVALID_ARGUMENT');
});

test('subscribeNewsletter keeps one record per address', async () => {
  await call('subscribeNewsletter', { email: 'alice@example.test' });
  await call('subscribeNewsletter', { email: 'ALICE@example.test' });
  assert.equal((await db.collection('newsletterSubscribers').get()).size, 1);
});

test('admin functions refuse visitors and customers', async () => {
  for (const name of ['updateBooking', 'deleteRecord', 'setAdminRole']) {
    assert.equal((await call(name, {})).error, 'PERMISSION_DENIED', name);
    assert.equal((await call(name, {}, { token: tokens.alice })).error, 'PERMISSION_DENIED', name);
  }
});

test('updateBooking enforces transitions and writes the audit log', async () => {
  await call('createBooking', booking());
  const [{ id: bookingId, ref }] = await allBookings();
  const update = (data) => call('updateBooking', { bookingId, ...data }, { token: tokens.boss });
  assert.equal((await update({ status: 'completed' })).error, 'FAILED_PRECONDITION');
  assert.equal((await update({ status: 'nonsense' })).error, 'FAILED_PRECONDITION');
  assert.equal((await update({ totalPrice: 5 })).error, 'FAILED_PRECONDITION');
  assert.equal((await update({ status: 'confirmed' })).status, 'confirmed');
  assert.equal((await update({ status: 'cancelled', adminNote: 'Customer asked' })).status, 'cancelled');
  assert.equal((await update({ status: 'confirmed' })).error, 'FAILED_PRECONDITION');
  assert.equal((await ref.get()).data().adminNote, undefined, 'the customer can read this document');
  assert.equal((await db.collection('bookingNotes').doc(ref.id).get()).data().note, 'Customer asked');
  const logs = (await db.collection('auditLogs').get()).docs.map((d) => d.data());
  assert.deepEqual(logs.map((l) => l.action).sort(), ['booking.cancelled', 'booking.confirmed']);
  assert.ok(logs.every((l) => l.actorUid === 'boss' && l.actorEmail === 'boss@example.test'));
});

test('a quote needs a price before it can be confirmed', async () => {
  await call('createBooking', booking({ type: 'quote' }));
  const [{ id: bookingId, ref }] = await allBookings();
  assert.equal((await call('updateBooking', { bookingId, status: 'confirmed' }, { token: tokens.boss })).error, 'FAILED_PRECONDITION');
  // A price alone is not an agreement: staff record how the customer accepted it.
  assert.equal((await call('updateBooking', { bookingId, status: 'confirmed', totalPrice: 2750 }, { token: tokens.boss })).error, 'FAILED_PRECONDITION');
  assert.equal((await call('updateBooking', { bookingId, status: 'confirmed', totalPrice: 2750, acceptedBy: 'phone' }, { token: tokens.boss })).status, 'confirmed');
  assert.equal((await ref.get()).data().totalPrice, 2750);
});

test('deleteRecord deletes and audits, without keeping customer details', async () => {
  await db.doc('inquiries/i1').set({ name: 'Private Person', message: 'secret', status: 'closed' });
  assert.equal((await call('deleteRecord', { collection: 'users', id: 'alice' }, { token: tokens.boss })).error, 'INVALID_ARGUMENT');
  assert.equal((await call('deleteRecord', { collection: 'inquiries', id: 'none' }, { token: tokens.boss })).error, 'NOT_FOUND');
  assert.equal((await call('deleteRecord', { collection: 'inquiries', id: 'i1' }, { token: tokens.boss })).deleted, true);
  assert.equal((await db.doc('inquiries/i1').get()).exists, false);
  const log = (await db.collection('auditLogs').get()).docs[0].data();
  assert.equal(log.action, 'inquiries.delete');
  assert.ok(!JSON.stringify(log).includes('Private Person'));
});

test('setAdminRole grants, revokes, and protects the caller', async () => {
  const as = { token: tokens.boss };
  assert.equal((await call('setAdminRole', { email: 'nobody@example.test' }, as)).error, 'NOT_FOUND');
  assert.ok((await call('setAdminRole', { email: 'alice@example.test' }, as)).message);
  assert.equal((await admin.auth().getUser('alice')).customClaims.admin, true);
  assert.ok((await call('setAdminRole', { email: 'alice@example.test', admin: false }, as)).message);
  assert.equal((await admin.auth().getUser('alice')).customClaims.admin, false);
  assert.equal((await call('setAdminRole', { email: 'boss@example.test', admin: false }, as)).error, 'FAILED_PRECONDITION');
  await admin.auth().createUser({ uid: 'unverified', email: 'new@example.test', password: 'emulator-only' });
  assert.equal((await call('setAdminRole', { email: 'new@example.test' }, as)).error, 'FAILED_PRECONDITION');
});

test('reviews: moderation, verified badge and rating follow the data', async () => {
  await db.doc('bookings/done').set({ userId: 'alice', packageId: PKG, status: 'completed' });
  const good = db.doc(`reviews/alice_${PKG}`);
  const rude = db.doc(`reviews/bob_${PKG}`);
  await good.set({ userId: 'alice', name: 'Alice', packageId: PKG, rating: 4, comment: 'A lovely safari.', status: 'pending' });
  await rude.set({ userId: 'bob', name: 'Bob', packageId: PKG, rating: 1, comment: 'This was shit honestly', status: 'pending' });
  const a = await until(async () => { const d = (await good.get()).data(); return 'verifiedBooking' in d && d; }, 'review check');
  const b = await until(async () => { const d = (await rude.get()).data(); return 'verifiedBooking' in d && d; }, 'review check');
  assert.equal(a.status, 'pending');
  assert.equal(a.verifiedBooking, true);
  assert.equal(b.status, 'rejected');
  assert.equal(b.verifiedBooking, false);

  const pkg = async () => (await db.doc(`packages/${PKG}`).get()).data();
  await good.update({ status: 'approved', updatedBy: 'boss' });
  await until(async () => (await pkg()).reviewCount === 1 && (await pkg()).rating === 4, 'rating after approval');
  await until(async () => (await db.collection('auditLogs').where('action', '==', 'reviews.update').get()).size === 1, 'audit entry');
  await good.update({ status: 'rejected' });
  await until(async () => (await pkg()).reviewCount === 0, 'rating after rejection');
});

test('the review check never undoes an approval', async () => {
  const ref = db.doc('reviews/early');
  await ref.set({ userId: 'alice', name: 'Alice', packageId: PKG, rating: 5, comment: 'Approved before the check ran.', status: 'approved' });
  await until(async () => (await ref.get()).data().verifiedBooking === false, 'the automatic check');
  assert.equal((await ref.get()).data().status, 'approved');
});

test('uploaded images get three WebP variants', async () => {
  const bucket = admin.storage().bucket();
  const image = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#2D5016' } }).jpeg().toBuffer();
  await bucket.file('gallery/test.jpg').save(image, { contentType: 'image/jpeg' });
  const names = await until(async () => {
    const [files] = await bucket.getFiles({ prefix: 'gallery/test' });
    return files.length === 4 && files.map((f) => f.name).sort();
  }, 'image variants');
  assert.deepEqual(names, ['gallery/test.jpg', 'gallery/test_full.webp', 'gallery/test_medium.webp', 'gallery/test_thumb.webp']);
  const [thumb] = await bucket.file('gallery/test_thumb.webp').download();
  assert.equal((await sharp(thumb).metadata()).width, 400);
});
