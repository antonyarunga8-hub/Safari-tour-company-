/** Money sums, statement checks, posting answers and visitor sources. No database needed. */
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const money = require('../../functions/lib/money');
const { adapterFor } = require('../../functions/lib/social');
const onlinePayments = require('../../functions/lib/onlinePayments');
const load = (file) => import(pathToFileURL(path.join(__dirname, '../..', file)).href);

afterEach(() => { for (const key of Object.keys(process.env)) if (key.startsWith('FACEBOOK_')) delete process.env[key]; });

test('a balance counts only real entries, in cents', async () => {
  const payments = [{ amountUsd: 0.1, status: 'recorded' }, { amountUsd: 0.2, status: 'recorded' }, { amountUsd: 500, status: 'void' }, { amountUsd: 100, status: 'recorded' }, { amountUsd: 70, status: 'pending' }];
  const refunds = [{ amountUsd: 20, status: 'paid' }, { amountUsd: 30, status: 'requested' }, { amountUsd: 40, status: 'declined' }];
  const expected = { received: 100.3, returned: 20, promised: 30, refundable: 50.3, due: 119.7 };
  assert.deepEqual(money.balance(payments, refunds, 200), expected);
  assert.equal(money.balance([], [], 0).due, null);
  assert.deepEqual((await load('admin/src/lib/money.js')).balance(payments, refunds, 200), expected);
});

test('a statement check finds every kind of difference', async () => {
  const records = [{ id: 'a', reference: 'QX1 2', amount: 100, currency: 'USD' }, { id: 'b', reference: 'B2', amount: 50, currency: 'USD' }, { id: 'c', reference: 'C3', amount: 10, currency: 'USD' }, { id: 'r', reference: 'R1', amount: -20, currency: 'USD' }];
  const { readStatement } = await load('admin/src/lib/money.js');
  const rows = readStatement('qx12, 100.00\nB2\t55\nZ9;1,250.50\n\nR1, -20').map((r) => ({ ...r, currency: 'USD' }));
  assert.deepEqual(rows.map((r) => r.amount), [100, 55, 1250.5, -20]);
  const result = money.reconcile(records, rows);
  assert.deepEqual(result.matched.map((m) => m.record.id), ['a', 'r']);
  assert.deepEqual(result.different.map((m) => m.record.id), ['b']);
  assert.deepEqual(result.onlyStatement.map((r) => r.reference), ['Z9']);
  assert.deepEqual(result.onlyRecords.map((r) => r.id), ['c']);
  // The same line twice on the statement is a difference, not a second match.
  assert.equal(money.reconcile(records.slice(0, 1), [rows[0], rows[0]]).onlyStatement.length, 1);
  assert.throws(() => readStatement('no amount here'), /Line 1/);
});

test('no online payment provider is connected', () => assert.equal(onlinePayments.isReady(), false));

test('Facebook: what was sent, and what each answer means', async () => {
  const facebook = adapterFor('facebook');
  assert.equal(facebook.ready(), false);
  assert.equal(adapterFor('instagram'), null);
  assert.equal(adapterFor('constructor'), null);
  Object.assign(process.env, { FACEBOOK_PAGE_ID: '12345', FACEBOOK_PAGE_TOKEN: 'secret-token' });
  let sent;
  const answer = (status, body) => async (url, options) => { sent = { url, ...options, body: JSON.parse(options.body) }; return { ok: status < 400, status, json: async () => body }; };
  const post = { text: 'Hello', link: 'https://example.test/x', imageUrl: '' };
  assert.deepEqual(await facebook.publish(post, answer(200, { id: '12345_9' })), { ok: true, postId: '12345_9', url: 'https://www.facebook.com/12345_9' });
  assert.match(sent.url, /\/12345\/feed$/);
  assert.ok(!sent.url.includes('secret-token'));
  assert.deepEqual(sent.body, { message: 'Hello', link: post.link });
  assert.equal((await facebook.publish({ ...post, imageUrl: 'https://example.test/a.jpg' }, answer(200, { id: '7', post_id: '12345_7' }))).postId, '12345_7');
  assert.deepEqual(sent.body, { url: 'https://example.test/a.jpg', caption: 'Hello\n\nhttps://example.test/x' });
  const refused = await facebook.publish(post, answer(400, { error: { code: 190 } }));
  assert.equal(refused.outcome, 'refused');
  assert.match(refused.reason, /expired/);
  for (const unclear of [answer(500, {}), answer(500, { error: { code: 2 } }), answer(200, {}), async () => { throw new Error('timeout'); }]) assert.equal((await facebook.publish(post, unclear)).outcome, 'unknown');
});

test('the portal names every page and source that is counted', async () => {
  const { VISIT_PAGES, VISIT_SOURCES, CHANNELS, PAY_METHODS, CURRENCIES } = await load('admin/src/lib/options.js');
  const source = require('node:fs').readFileSync(path.join(__dirname, '../../functions/visits.js'), 'utf8');
  const list = (name) => source.match(new RegExp(`const ${name} = \\[([^\\]]+)\\]`))[1].match(/[\w-]+/g);
  assert.deepEqual(Object.keys(VISIT_PAGES).sort(), list('PAGES').sort());
  for (const id of list('SOURCES')) assert.ok(VISIT_SOURCES[id] || CHANNELS[id], id);
  assert.deepEqual(Object.keys(PAY_METHODS), money.METHODS);
  assert.deepEqual(Object.keys(CURRENCIES), money.CURRENCIES);
});
