/** Logging in, linking Google, recovery and sessions, against the Auth emulator. */
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithCredential, linkWithCredential, GoogleAuthProvider,
  sendPasswordResetEmail, confirmPasswordReset, sendEmailVerification, signOut,
} = require('firebase/auth');

const PROJECT = 'demo-wild-safari';
const HOST = 'http://127.0.0.1:9299';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9299';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
process.env.GCLOUD_PROJECT = PROJECT;
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT });
const { signOutEverywhere } = require('../../functions/account');

let app; let auth;
const google = (sub, email) => GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true, name: 'Ann Test' }));
const codes = async () => (await (await fetch(`${HOST}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()).oobCodes;
before(() => {
  app = initializeApp({ apiKey: 'fake', projectId: PROJECT }, 'auth-test');
  auth = getAuth(app);
  connectAuthEmulator(auth, HOST, { disableWarnings: true });
});
beforeEach(async () => { await signOut(auth); await fetch(`${HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' }); });
after(() => deleteApp(app));

test('email accounts: sign up, log out, wrong password, recovery', async () => {
  const { user } = await createUserWithEmailAndPassword(auth, 'ann@example.test', 'first-secret');
  await sendEmailVerification(user);
  await signOut(auth);
  assert.equal(auth.currentUser, null);
  await assert.rejects(signInWithEmailAndPassword(auth, 'ann@example.test', 'wrong'), /auth\/(wrong-password|invalid-credential)/);
  await sendPasswordResetEmail(auth, 'ann@example.test');
  const sent = await codes();
  assert.deepEqual(sent.map((c) => c.requestType).sort(), ['PASSWORD_RESET', 'VERIFY_EMAIL']);
  const reset = sent.find((c) => c.requestType === 'PASSWORD_RESET').oobCode;
  await confirmPasswordReset(auth, reset, 'second-secret');
  await assert.rejects(confirmPasswordReset(auth, reset, 'third-secret'), /auth\/invalid-action-code/, 'a link works once');
  await assert.rejects(signInWithEmailAndPassword(auth, 'ann@example.test', 'first-secret'));
  assert.equal((await signInWithEmailAndPassword(auth, 'ann@example.test', 'second-secret')).user.uid, user.uid);
});

test('connecting Google keeps the same account, its role and the password', async () => {
  const { user } = await createUserWithEmailAndPassword(auth, 'ann@example.test', 'first-secret');
  await admin.auth().setCustomUserClaims(user.uid, { roles: ['sales'] });
  await linkWithCredential(user, google('g-1', 'ann@example.test'));
  await signOut(auth);
  const again = await signInWithCredential(auth, google('g-1', 'ann@example.test'));
  assert.equal(again.user.uid, user.uid);
  assert.deepEqual((await again.user.getIdTokenResult(true)).claims.roles, ['sales']);
  await signOut(auth);
  assert.equal((await signInWithEmailAndPassword(auth, 'ann@example.test', 'first-secret')).user.uid, user.uid);
});

test('a Google login gives no staff access and cannot be taken over by a second account', async () => {
  const first = await signInWithCredential(auth, google('g-2', 'bea@example.test'));
  const { claims } = await first.user.getIdTokenResult();
  assert.deepEqual([claims.admin, claims.roles], [undefined, undefined]);
  await signOut(auth);
  const { user } = await createUserWithEmailAndPassword(auth, 'cal@example.test', 'first-secret');
  await assert.rejects(linkWithCredential(user, google('g-2', 'bea@example.test')), /credential-already-in-use/);
});

test('log out on every device ends the other sessions, and needs a login', async () => {
  await assert.rejects(signOutEverywhere.run({ data: {}, rawRequest: {} }), /Log in first/);
  const { user } = await createUserWithEmailAndPassword(auth, 'dee@example.test', 'first-secret');
  const token = await user.getIdToken();
  await new Promise((r) => { setTimeout(r, 1500); });
  await signOutEverywhere.run({ data: {}, auth: { uid: user.uid, token: {} }, rawRequest: {} });
  await assert.rejects(admin.auth().verifyIdToken(token, true), /revoked/);
});
