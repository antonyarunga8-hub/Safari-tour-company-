/**
 * Grants the administrator claim to an existing account.
 *
 *   Emulator:  node scripts/setup-admin.js person@example.com
 *   Live:      node scripts/setup-admin.js person@example.com --project ID --confirm ID
 */
const admin = require('firebase-admin');
const { resolveTarget, assertOwnEmulator } = require('./lib-target');

const [identifier, ...rest] = process.argv.slice(2);
if (!identifier || identifier.startsWith('--')) {
  console.error('Please provide a user email or UID as the first argument.');
  process.exit(1);
}
const { projectId, live } = resolveTarget(rest);
admin.initializeApp({ projectId, ...(live ? { credential: admin.credential.applicationDefault() } : {}) });

const run = async () => {
  if (!live) await assertOwnEmulator();
  const auth = admin.auth();
  const user = identifier.includes('@') ? await auth.getUserByEmail(identifier) : await auth.getUser(identifier);
  await auth.setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
  const db = admin.firestore();
  await db.collection('users').doc(user.uid).set({
    role: 'admin',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  await db.collection('auditLogs').add({
    action: 'admin.grant',
    target: `users/${user.uid}`,
    actorUid: null,
    actorEmail: 'scripts/setup-admin.js',
    details: { email: user.email || null },
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  console.log(`Granted admin to ${user.email || user.uid} on ${projectId}. They must sign out and in again.`);
};

run().then(() => process.exit(0)).catch((error) => {
  console.error('Could not grant admin:', error.message);
  process.exit(1);
});
