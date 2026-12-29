const { test, before, beforeEach, after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp,
} = require('firebase/firestore');
const { ref, uploadBytes, getBytes } = require('firebase/storage');

const root = path.join(__dirname, '..', '..');
const PKG = 'package-kenya-big-five';
let env; let guest; let alice; let bob; let boss;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-tests',
    firestore: { rules: fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8') },
    storage: { rules: fs.readFileSync(path.join(root, 'storage.rules'), 'utf8') },
  });
  guest = env.unauthenticatedContext().firestore();
  alice = env.authenticatedContext('alice', { email: 'alice@example.test' }).firestore();
  bob = env.authenticatedContext('bob', { email: 'bob@example.test' }).firestore();
  boss = env.authenticatedContext('boss', { email: 'boss@example.test', admin: true }).firestore();
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'packages', PKG), { title: 'Kenya', priceFrom: 1500, durationDays: 5, rating: 5, reviewCount: 1 });
    await setDoc(doc(db, 'bookings/b1'), { userId: 'alice', status: 'pending', customer: { name: 'Alice' } });
    await setDoc(doc(db, 'inquiries/i1'), { status: 'new', message: 'private' });
    await setDoc(doc(db, 'reviews/r-ok'), { status: 'approved', packageId: PKG });
    await setDoc(doc(db, 'reviews/r-wait'), { status: 'pending', packageId: PKG });
    await setDoc(doc(db, 'users/alice'), { name: 'Alice', email: 'alice@example.test', role: 'customer' });
    await setDoc(doc(db, 'auditLogs/l1'), { action: 'x' });
    await setDoc(doc(db, 'rateLimits/x'), { count: 1 });
    await setDoc(doc(db, 'newsletterSubscribers/x'), { email: 'x@example.test' });
  });
});

const stamp = (uid) => ({ updatedBy: uid, updatedAt: serverTimestamp() });

test('bookings: nobody can write directly, not even an admin', async () => {
  const forged = { status: 'confirmed', totalPrice: 1, userId: 'alice' };
  for (const db of [guest, alice, boss]) {
    await assertFails(addDoc(collection(db, 'bookings'), forged));
    await assertFails(updateDoc(doc(db, 'bookings/b1'), { status: 'confirmed' }));
    await assertFails(deleteDoc(doc(db, 'bookings/b1')));
  }
});

test('bookings: only the owner and admins can read', async () => {
  await assertSucceeds(getDoc(doc(alice, 'bookings/b1')));
  await assertSucceeds(getDoc(doc(boss, 'bookings/b1')));
  await assertFails(getDoc(doc(bob, 'bookings/b1')));
  await assertFails(getDoc(doc(guest, 'bookings/b1')));
  await assertSucceeds(getDocs(query(collection(alice, 'bookings'), where('userId', '==', 'alice'))));
  await assertFails(getDocs(query(collection(bob, 'bookings'), where('userId', '==', 'alice'))));
  await assertFails(getDocs(collection(alice, 'bookings')));
});

test('inquiries: no direct create, private, admins may only change status', async () => {
  await assertFails(addDoc(collection(guest, 'inquiries'), { name: 'x', message: 'x' }));
  await assertFails(getDoc(doc(alice, 'inquiries/i1')));
  await assertSucceeds(updateDoc(doc(boss, 'inquiries/i1'), { status: 'responded', ...stamp('boss') }));
  await assertFails(updateDoc(doc(boss, 'inquiries/i1'), { message: 'edited', ...stamp('boss') }));
  await assertFails(updateDoc(doc(boss, 'inquiries/i1'), { status: 'anything', ...stamp('boss') }));
  await assertFails(updateDoc(doc(alice, 'inquiries/i1'), { status: 'closed', ...stamp('alice') }));
  await assertFails(deleteDoc(doc(boss, 'inquiries/i1')));
});

const review = (over = {}) => ({
  userId: 'alice', name: 'Alice', packageId: PKG, rating: 5, comment: 'A wonderful safari.', status: 'pending', createdAt: serverTimestamp(), ...over,
});

test('reviews: a valid review is accepted once per person and safari', async () => {
  const target = doc(alice, 'reviews', `alice_${PKG}`);
  await assertSucceeds(setDoc(target, review()));
  await assertFails(setDoc(target, review({ comment: 'Trying to rewrite my review.' })));
});

test('reviews: forged or invalid reviews are refused', async () => {
  const target = doc(alice, 'reviews', `alice_${PKG}`);
  for (const bad of [
    { status: 'approved' }, { userId: 'bob' }, { rating: 6 }, { rating: 0 }, { rating: 4.5 }, { comment: 'short' },
    { comment: 'x'.repeat(2001) }, { verifiedBooking: true }, { createdAt: new Date(2020, 1, 1) },
  ]) await assertFails(setDoc(target, review(bad)));
  await assertFails(setDoc(doc(alice, 'reviews/another-id'), review()));
  await assertFails(setDoc(doc(alice, 'reviews/alice_missing'), review({ packageId: 'missing' })));
  await assertFails(setDoc(doc(guest, 'reviews', `alice_${PKG}`), review()));
});

test('reviews: only approved ones are public, only admins moderate', async () => {
  await assertSucceeds(getDoc(doc(guest, 'reviews/r-ok')));
  await assertFails(getDoc(doc(guest, 'reviews/r-wait')));
  await assertSucceeds(getDocs(query(collection(guest, 'reviews'), where('status', '==', 'approved'))));
  await assertFails(getDocs(collection(guest, 'reviews')));
  await assertFails(updateDoc(doc(alice, 'reviews/r-wait'), { status: 'approved', ...stamp('alice') }));
  await assertSucceeds(updateDoc(doc(boss, 'reviews/r-wait'), { status: 'approved', ...stamp('boss') }));
  await assertFails(updateDoc(doc(boss, 'reviews/r-ok'), { comment: 'put words in their mouth', ...stamp('boss') }));
});

test('packages: public read, attributed admin writes, server-owned rating', async () => {
  const pkg = { title: 'New', priceFrom: 100, durationDays: 2 };
  await assertSucceeds(getDocs(collection(guest, 'packages')));
  await assertFails(setDoc(doc(alice, 'packages/p2'), { ...pkg, ...stamp('alice') }));
  await assertSucceeds(setDoc(doc(boss, 'packages/p2'), { ...pkg, ...stamp('boss') }));
  await assertFails(setDoc(doc(boss, 'packages/p3'), { ...pkg, rating: 4.8, ...stamp('boss') }));
  await assertFails(setDoc(doc(boss, 'packages/p3'), { ...pkg, priceFrom: 0, ...stamp('boss') }));
  await assertFails(setDoc(doc(boss, 'packages/p3'), { ...pkg, ...stamp('alice') }));
  await assertFails(updateDoc(doc(boss, 'packages', PKG), { rating: 1, ...stamp('boss') }));
  await assertSucceeds(updateDoc(doc(boss, 'packages', PKG), { isActive: false, ...stamp('boss') }));
  await assertFails(deleteDoc(doc(boss, 'packages', PKG)));
});

test('users: own profile only, and never a role change', async () => {
  const profile = { name: 'Bob', email: 'bob@example.test', role: 'customer', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(bob, 'users/bob'), profile));
  await assertFails(updateDoc(doc(bob, 'users/bob'), { role: 'admin' }));
  await assertSucceeds(updateDoc(doc(bob, 'users/bob'), { lastLogin: serverTimestamp() }));
  await assertFails(getDoc(doc(bob, 'users/alice')));
  const carol = env.authenticatedContext('carol', { email: 'carol@example.test' }).firestore();
  await assertFails(setDoc(doc(carol, 'users/carol'), { ...profile, email: 'carol@example.test', role: 'admin' }));
  await assertFails(setDoc(doc(carol, 'users/carol'), { ...profile, email: 'someone@else.test' }));
});

test('settings: public read, validated admin write', async () => {
  await assertSucceeds(getDoc(doc(guest, 'settings/public')));
  await assertFails(getDoc(doc(guest, 'settings/private')));
  await assertSucceeds(setDoc(doc(boss, 'settings/public'), { usdToKes: 129.5, ...stamp('boss') }));
  await assertFails(setDoc(doc(boss, 'settings/public'), { usdToKes: -1, ...stamp('boss') }));
  await assertFails(setDoc(doc(alice, 'settings/public'), { usdToKes: 1, ...stamp('alice') }));
});

test('internal collections are closed', async () => {
  await assertSucceeds(getDoc(doc(boss, 'auditLogs/l1')));
  await assertFails(getDoc(doc(alice, 'auditLogs/l1')));
  await assertFails(setDoc(doc(boss, 'auditLogs/l1'), { action: 'rewritten' }));
  await assertSucceeds(getDoc(doc(boss, 'bookingNotes/x')));
  await assertFails(getDoc(doc(alice, 'bookingNotes/x')));
  await assertFails(setDoc(doc(boss, 'bookingNotes/x'), { note: 'direct' }));
  await assertSucceeds(getDoc(doc(boss, 'newsletterSubscribers/x')));
  await assertFails(getDoc(doc(alice, 'newsletterSubscribers/x')));
  for (const db of [guest, alice, boss]) {
    await assertFails(getDoc(doc(db, 'rateLimits/x')));
    await assertFails(setDoc(doc(db, 'submissionLocks/x'), { a: 1 }));
    await assertFails(addDoc(collection(db, 'quotes'), { a: 1 }));
  }
});

test('storage: admins upload images only, everyone can view', async () => {
  const bytes = new Uint8Array(16);
  const admin = env.authenticatedContext('boss', { admin: true }).storage();
  const user = env.authenticatedContext('alice').storage();
  const anyone = env.unauthenticatedContext().storage();
  await assertSucceeds(uploadBytes(ref(admin, 'gallery/a.jpg'), bytes, { contentType: 'image/jpeg' }));
  await assertSucceeds(getBytes(ref(anyone, 'gallery/a.jpg')));
  await assertFails(uploadBytes(ref(user, 'gallery/b.jpg'), bytes, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(anyone, 'gallery/b.jpg'), bytes, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(admin, 'gallery/b.svg'), bytes, { contentType: 'image/svg+xml' }));
  await assertFails(uploadBytes(ref(admin, 'gallery/b.html'), bytes, { contentType: 'text/html' }));
  await assertFails(uploadBytes(ref(admin, 'other/b.jpg'), bytes, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(admin, 'gallery/big.jpg'), new Uint8Array(10 * 1024 * 1024 + 1), { contentType: 'image/jpeg' }));
});

const STAFF_COLLECTIONS = {
  customers: ['sales'], leads: ['sales'], interactions: ['sales'], conversations: ['sales'], 'conversations/x/messages': ['sales'],
  bookings: ['sales'], bookingNotes: ['sales'], inquiries: ['sales'], messageTemplates: ['sales', 'suppliers'],
  suppliers: ['sales', 'suppliers'], bookingServices: ['sales', 'suppliers'],
  campaigns: ['marketing', 'marketing_lead'], contentItems: ['marketing', 'marketing_lead'], newsletterSubscribers: ['marketing', 'marketing_lead'],
  contentRevisions: ['content'], staff: ['sales', 'suppliers', 'content', 'marketing', 'marketing_lead'], auditLogs: [], automationRuns: [], users: [],
};
const ROLES = ['sales', 'suppliers', 'content', 'marketing', 'marketing_lead'];
const contexts = {};
const as = (role) => {
  if (!contexts[role]) {
    const context = env.authenticatedContext(`${role}-person`, { roles: [role] });
    const db = context.firestore();
    contexts[role] = { firestore: () => db, storage: () => context.storage() };
  }
  return contexts[role];
};

test('staff roles read only their own area, and nobody writes operating records directly', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const name of Object.keys(STAFF_COLLECTIONS)) await setDoc(doc(db, `${name}/x`), { a: 1 });
  });
  const forged = env.authenticatedContext('mallory', { roles: ['owner'] }).firestore();
  for (const [name, readers] of Object.entries(STAFF_COLLECTIONS)) {
    for (const role of ROLES) await (readers.includes(role) ? assertSucceeds : assertFails)(getDoc(doc(as(role).firestore(), `${name}/x`)));
    for (const db of [guest, alice, forged]) await assertFails(getDoc(doc(db, `${name}/x`)));
    await assertSucceeds(getDoc(doc(boss, `${name}/x`)));
    if (['inquiries'].includes(name)) continue;
    for (const db of [boss, as('sales').firestore(), alice]) await assertFails(setDoc(doc(db, `${name}/new`), { a: 1 }));
  }
});

test('tasks are visible to their own team, and general tasks to all staff', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const area of ['sales', 'marketing', 'general']) await setDoc(doc(db, `tasks/${area}`), { area });
  });
  const sales = as('sales').firestore();
  await assertSucceeds(getDocs(query(collection(sales, 'tasks'), where('area', 'in', ['general', 'sales']))));
  await assertFails(getDocs(collection(sales, 'tasks')));
  await assertSucceeds(getDoc(doc(as('marketing_lead').firestore(), 'tasks/marketing')));
  await assertFails(getDocs(query(collection(alice, 'tasks'), where('area', '==', 'general'))));
});

test('an administrator can list every collection the portal shows', async () => {
  for (const name of ['packages', 'bookings', 'reviews', 'inquiries', 'gallery', 'staff', 'tasks', 'customers', 'leads', 'interactions', 'conversations', 'messageTemplates',
    'suppliers', 'bookingServices', 'destinations', 'pages', 'contentRevisions', 'campaigns', 'contentItems', 'automationRuns', 'auditLogs']) {
    await assertSucceeds(getDocs(collection(boss, name)));
  }
});

test('visitors see published pages and destinations only', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const name of ['pages', 'destinations']) for (const status of ['draft', 'published']) await setDoc(doc(db, `${name}/${status}`), { status });
  });
  const editor = as('content').firestore();
  for (const name of ['pages', 'destinations']) {
    await assertSucceeds(getDoc(doc(guest, `${name}/published`)));
    await assertSucceeds(getDoc(doc(guest, `${name}/not-there`)));
    await assertFails(getDoc(doc(guest, `${name}/draft`)));
    await assertSucceeds(getDocs(query(collection(guest, name), where('status', '==', 'published'))));
    await assertFails(getDocs(collection(guest, name)));
    await assertSucceeds(getDocs(collection(editor, name)));
    await assertFails(setDoc(doc(editor, `${name}/published`), { status: 'published' }));
  }
});

test('content staff edit packages; other staff cannot', async () => {
  const pkg = (uid) => ({ title: 'New', priceFrom: 10, durationDays: 2, ...stamp(uid) });
  await assertSucceeds(setDoc(doc(as('content').firestore(), 'packages/new'), pkg('content-person')));
  await assertFails(setDoc(doc(as('sales').firestore(), 'packages/new2'), pkg('sales-person')));
});

test('storage: supplier documents are private and cannot be replaced', async () => {
  const pdf = { contentType: 'application/pdf' };
  const at = (context) => ref(context.storage(), 'supplier-docs/s1/licence.pdf');
  const bytes = new Uint8Array([1, 2, 3]);
  await assertFails(uploadBytes(at(as('sales')), bytes, pdf));
  await assertFails(uploadBytes(at(as('suppliers')), bytes, { contentType: 'text/html' }));
  await assertSucceeds(uploadBytes(at(as('suppliers')), bytes, pdf));
  await assertFails(uploadBytes(at(as('suppliers')), bytes, pdf));
  await assertSucceeds(getBytes(at(as('suppliers'))));
  await assertFails(getBytes(at(as('sales'))));
  await assertFails(getBytes(at(env.unauthenticatedContext())));
  await assertSucceeds(uploadBytes(ref(as('marketing').storage(), 'marketing/a.jpg'), bytes, { contentType: 'image/jpeg' }));
  await assertFails(uploadBytes(ref(as('marketing').storage(), 'content/a.jpg'), bytes, { contentType: 'image/jpeg' }));
});
