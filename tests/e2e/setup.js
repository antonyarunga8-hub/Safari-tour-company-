const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { resolveTarget, assertOwnEmulator, EMULATOR_PROJECT } = require('../../scripts/lib-target');

const SDK_CACHE = path.join(__dirname, '../../node_modules/.cache/firebase-sdk');

/** Downloads the exact SDK files the pages use, once, so tests do not depend on network speed. */
const cacheSdk = async () => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  const urls = new Set(html.match(/https:\/\/www\.gstatic\.com\/firebasejs\/[^"']+\.js/g));
  for (const url of urls) {
    const file = path.join(SDK_CACHE, ...new URL(url).pathname.split('/').slice(2));
    if (fs.existsSync(file)) continue;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not download ${url}: ${response.status}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
};

/** Starts every run from the same demo data. Only ever touches this project's emulators. */
module.exports = async () => {
  resolveTarget([]);
  await assertOwnEmulator();
  await cacheSdk();
  const { FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST } = process.env;
  await fetch(`http://${FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' });
  execFileSync(process.execPath, ['scripts/seed-data.js'], { stdio: 'inherit' });
};
module.exports.SDK_CACHE = SDK_CACHE;
