/** The staging copy must never lead to the live project, and making it must never change the live files. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepare, productionConfig } = require('../../scripts/staging');

const root = path.join(__dirname, '../..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'staging-'));
const live = productionConfig(root);
const config = { apiKey: 'test-key-staging', authDomain: 'example-staging.firebaseapp.com', projectId: 'example-staging', storageBucket: 'example-staging.firebasestorage.app', messagingSenderId: '111111111111', appId: '1:111111111111:web:abcdef' };
const read = (...name) => fs.readFileSync(path.join(...name), 'utf8');
after(() => {
  const link = path.join(out, 'functions/node_modules');
  if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link);
  fs.rmSync(out, { recursive: true, force: true });
});

test('staging: values of the live project, another project or a demo name are refused', () => {
  for (const key of Object.keys(config)) {
    assert.throws(() => prepare({ config: { ...config, [key]: live[key] }, out }), /live project/, key);
    assert.throws(() => prepare({ config: { ...config, [key]: '' }, out }), /missing or not valid/, key);
  }
  assert.throws(() => prepare({ config: { ...config, storageBucket: 'someone-else.firebasestorage.app' }, out }), /different projects/);
  assert.throws(() => prepare({ config: { ...config, projectId: 'demo-staging' }, out }), /emulators/);
});

test('staging: the copy names only the staging project, and the live files stay as they are', () => {
  const files = ['public/assets/js/firebase-config.js', 'public/index.html', 'functions/lib/links.js', 'firebase.json', 'public/robots.txt'];
  const before = files.map((f) => read(root, f));
  assert.equal(prepare({ config, out }).email, false);
  prepare({ config, out }); // Making it again must not reach the linked packages.
  assert.deepEqual(files.map((f) => read(root, f)), before);
  assert.ok(fs.existsSync(path.join(root, 'functions/node_modules/firebase-admin/package.json')));

  assert.match(read(out, 'functions/lib/links.js'), /https:\/\/example-staging\.web\.app/);
  assert.match(read(out, 'public/assets/js/firebase-config.js'), /projectId: 'example-staging'/);
  assert.match(read(out, 'public/index.html'), /Test site: requests here are not real/);
  assert.match(read(out, 'public/robots.txt'), /Disallow: \/\n/);
  assert.match(read(out, 'firebase.json'), /noindex/);
  assert.deepEqual(JSON.parse(read(out, '.firebaserc')), { projects: { default: 'example-staging' } });
  assert.equal(read(out, 'firestore.rules'), read(root, 'firestore.rules'));
  assert.deepEqual(fs.readdirSync(path.join(out, 'functions')).filter((f) => f.startsWith('.env')), []);
});

test('no shortcut called dev or staging leads to the live project', () => {
  assert.deepEqual(Object.keys(JSON.parse(read(root, '.firebaserc')).projects).sort(), ['default', 'production']);
});
