/**
 * Fills a database with the safari catalogue.
 *
 *   Emulator:  node scripts/seed-data.js            packages, gallery, demo customers, bookings and reviews
 *   Live:      node scripts/seed-data.js --project ID --confirm ID
 *              packages and gallery only, and only documents that do not exist yet
 *
 * Demo customers, bookings and reviews are never written to a live project.
 */
const admin = require('firebase-admin');
const path = require('path');
const { pathToFileURL } = require('url');
const { resolveTarget, assertOwnEmulator } = require('./lib-target');

const { projectId, live } = resolveTarget();
admin.initializeApp({ projectId, ...(live ? { credential: admin.credential.applicationDefault() } : {}) });
const db = admin.firestore();
const now = admin.firestore.FieldValue.serverTimestamp;

const GALLERY = [
  ['lion-pride', 'Lion Pride', ['wildlife']],
  ['sunset-acacia', 'Sunset Acacia', ['landscape']],
  ['safari-vehicle', 'Safari Vehicle', ['safari']],
  ['wildebeest-migration', 'Great Migration', ['wildlife']],
  ['elephant-kilimanjaro', 'Elephant at Kilimanjaro', ['wildlife', 'landscape']],
  ['gorilla-trekking', 'Gorilla Trekking', ['wildlife']],
  ['zanzibar-beach', 'Zanzibar Beach', ['landscape']],
  ['maasai-culture', 'Maasai Culture', ['culture']],
  ['hero-safari', 'Safari Experience', ['safari']],
];

const createMissing = async (collection, docs) => {
  let created = 0;
  for (const { id, ...data } of docs) {
    try {
      await db.collection(collection).doc(id).create({ ...data, createdAt: now(), updatedAt: now() });
      created++;
    } catch (error) {
      if (error.code !== 6) throw error; // 6 = already exists: never overwrite real content
    }
  }
  console.log(`${collection}: ${created} created, ${docs.length - created} already there`);
};

const seedDemo = async () => {
  const users = [
    { uid: 'demo-admin', email: 'admin@example.test', displayName: 'Demo Admin', admin: true },
    ...['sales', 'suppliers', 'content', 'marketing', 'marketing_lead', 'operations', 'manager'].map((role) => ({ uid: `demo-${role}`, email: `${role}@example.test`, displayName: `Demo ${role.replace('_', ' ')}`, roles: [role] })),
    { uid: 'demo-customer', email: 'customer@example.test', displayName: 'Demo Customer' },
  ];
  for (const { admin: isAdmin, roles, ...user } of users) {
    // Emulator-only accounts. The password is a fixture, not a secret.
    await admin.auth().createUser({ ...user, password: 'emulator-only', emailVerified: true })
      .catch((error) => { if (!/already-exists/.test(error.code)) throw error; });
    if (!isAdmin && !roles) continue;
    await admin.auth().setCustomUserClaims(user.uid, isAdmin ? { admin: true } : { roles });
    await createMissing('staff', [{ id: user.uid, name: user.displayName, email: user.email, title: '', responsibilities: '', admin: Boolean(isAdmin), roles: roles || [], active: true }]);
  }
  const booking = (id, pkg, title, price, guests, start, end, status) => ({
    id,
    type: 'booking',
    reference: `WST-${id.toUpperCase()}`,
    packageId: pkg,
    packageTitle: title,
    customer: { name: 'Demo Customer', email: 'customer@example.test', phone: '+254 700 000 000' },
    guests,
    startDate: start,
    endDate: end,
    travelDates: `${start} to ${end}`,
    roomType: 'lodge',
    specialRequests: '',
    pricePerPerson: price,
    totalPrice: price * guests,
    currency: 'USD',
    status,
    userId: 'demo-customer',
    notifications: { customer: 'not_configured', admin: 'not_configured' },
  });
  await createMissing('bookings', [
    booking('demo1', 'package-serengeti-explorer', 'Serengeti Explorer', 1800, 2, '2027-10-10', '2027-10-16', 'pending'),
    booking('demo2', 'package-kenya-big-five', 'Kenya Big Five Safari', 1500, 4, '2026-11-01', '2026-11-05', 'completed'),
  ]);
  await createMissing('reviews', [
    { id: 'demo-review-1', userId: 'demo-other', name: 'Demo Reviewer', packageId: 'package-kenya-big-five', rating: 5, comment: 'Demo review used only in the emulator.', status: 'approved' },
    { id: 'demo-review-2', userId: 'demo-other-2', name: 'Demo Reviewer Two', packageId: 'package-kenya-big-five', rating: 3, comment: 'Second demo review awaiting moderation.', status: 'pending' },
  ]);
  await createMissing('inquiries', [
    { id: 'demo-inquiry', name: 'Demo Customer', email: 'customer@example.test', phone: '', subject: 'custom', message: 'Demo inquiry used only in the emulator.', status: 'new' },
  ]);
};

const run = async () => {
  if (!live) await assertOwnEmulator();
  const file = path.join(__dirname, '..', 'public', 'assets', 'js', 'catalog-data.js');
  const { staticPackages } = await import(pathToFileURL(file).href);
  console.log(`Seeding ${projectId} (${live ? 'LIVE' : 'emulator'})`);
  await createMissing('packages', staticPackages.map((pkg) => ({
    id: pkg.id,
    slug: pkg.slug,
    title: pkg.title,
    location: pkg.destination,
    durationDays: pkg.duration,
    priceFrom: pkg.price,
    description: pkg.description,
    highlights: pkg.highlights,
    itinerary: pkg.itinerary.map(({ day, title, content }) => ({ day, title, description: content })),
    images: pkg.images,
    heroImage: pkg.image,
    isActive: true,
  })));
  await createMissing('gallery', GALLERY.map(([name, caption, tags], i) => ({
    id: `gallery-${name}`, imageUrl: `/assets/images/${name}.jpg`, caption, tags, order: i + 1,
  })));
  if (!live) await seedDemo();
};

run().then(() => process.exit(0)).catch((error) => {
  console.error('Seeding failed:', error.message);
  process.exit(1);
});
