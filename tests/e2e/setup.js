const { execFileSync } = require('child_process');
const { resolveTarget, assertOwnEmulator, EMULATOR_PROJECT } = require('../../scripts/lib-target');

/** Starts every run from the same demo data. Only ever touches this project's emulators. */
module.exports = async () => {
  resolveTarget([]);
  await assertOwnEmulator();
  const { FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST } = process.env;
  await fetch(`http://${FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' });
  execFileSync(process.execPath, ['scripts/seed-data.js'], { stdio: 'inherit' });
};
