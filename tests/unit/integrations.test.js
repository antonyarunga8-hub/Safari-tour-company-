/** Provider rules that need no database: error classes, templates, settings and delivery states. */
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const sgMail = require('../../functions/node_modules/@sendgrid/mail');
const mail = require('../../functions/lib/email');
const whatsapp = require('../../functions/lib/whatsapp');
const { stateOf, RANK } = require('../../functions/lib/outbox');
const { inspect, publicKey } = require('../../functions/lib/config');

const realSend = sgMail.send;
afterEach(() => {
  sgMail.send = realSend;
  for (const key of Object.keys(process.env)) if (/^(WHATSAPP_|SENDGRID|MAIL_FROM|ADMIN_EMAIL)/.test(key)) delete process.env[key];
});
const meta = (...answers) => {
  const calls = [];
  const request = async (url, options) => {
    calls.push(JSON.parse(options.body));
    const [status, body] = answers[Math.min(calls.length, answers.length) - 1];
    return { ok: status < 400, status, json: async () => body };
  };
  return { calls, request };
};

test('WhatsApp repeats only what Meta clearly did not send', async () => {
  Object.assign(process.env, { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' });
  const busy = [400, { error: { code: 130429 } }];
  const recovered = meta(busy, [200, { messages: [{ id: 'wamid.1' }] }]);
  assert.deepEqual(await whatsapp.sendText('254700', 'Hi', recovered.request, [0, 0]), { ok: true, messageId: 'wamid.1' });
  assert.equal(recovered.calls.length, 2);
  const stillBusy = meta(busy);
  assert.equal((await whatsapp.sendText('254700', 'Hi', stillBusy.request, [0, 0])).outcome, 'temporary');
  assert.equal(stillBusy.calls.length, 3);
  const refused = meta([400, { error: { code: 131026 } }]);
  assert.equal((await whatsapp.sendText('254700', 'Hi', refused.request, [0, 0])).outcome, 'refused');
  assert.equal(refused.calls.length, 1);
  const silent = meta([502, {}]);
  assert.equal((await whatsapp.sendText('254700', 'Hi', silent.request, [0, 0])).outcome, 'unknown');
  assert.equal(silent.calls.length, 1, 'it may have been sent, so it is not repeated');
});

test('a template goes out as Meta expects it', async () => {
  Object.assign(process.env, { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' });
  const { calls, request } = meta([200, { messages: [{ id: 'wamid.2' }] }]);
  await whatsapp.sendTemplate('254700', { name: 'trip_news', language: 'en', values: ['Ann', '3 May'] }, request);
  assert.deepEqual(calls[0], {
    messaging_product: 'whatsapp', recipient_type: 'individual', to: '254700', type: 'template',
    template: { name: 'trip_news', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Ann' }, { type: 'text', text: '3 May' }] }] },
  });
});

test('delivery reports keep the time and the reason of a failure', () => {
  const { statuses } = whatsapp.parseEvents({ entry: [{ changes: [{ field: 'messages', value: { statuses: [
    { id: 'a', status: 'failed', timestamp: '1750030073', errors: [{ code: 131049, title: 'Held' }] }, { id: 'b', status: 'played', timestamp: '1750030074' },
  ] } }] }] });
  assert.deepEqual(statuses, [{ id: 'a', status: 'failed', atMs: 1750030073000, code: 131049 }, { id: 'b', status: 'read', atMs: 1750030074000 }]);
});

test('email: accepted, refused and unreachable are three different answers', async () => {
  Object.assign(process.env, { SENDGRID_API_KEY: 'SG.unit', ADMIN_EMAIL: 'team@example.test', MAIL_FROM: 'from@example.test' });
  let sent;
  sgMail.send = async (message) => { sent = message; return [{ headers: { 'x-message-id': 'abc' } }]; };
  assert.deepEqual(await mail.attempt({ to: 'a@example.test', subject: 'S', text: 'T' }), { result: 'sent', messageId: 'abc' });
  assert.equal(sent.trackingSettings.clickTracking.enable, false, 'private links are never rewritten');
  sgMail.send = async () => { throw Object.assign(new Error('no'), { code: 401 }); };
  assert.deepEqual(await mail.attempt({ to: 'a@example.test' }), { result: 'failed', code: 401, temporary: false });
  for (const code of [429, 503, 'ECONNRESET']) {
    sgMail.send = async () => { throw Object.assign(new Error('no'), { code }); };
    assert.equal((await mail.attempt({ to: 'a@example.test' })).temporary, true, String(code));
  }
});

test('only a delivery report makes an email delivered', () => {
  assert.equal(stateOf({ event: 'processed' }), 'accepted');
  assert.equal(stateOf({ event: 'delivered' }), 'delivered');
  assert.equal(stateOf({ event: 'bounce', type: 'bounce' }), 'bounced');
  assert.equal(stateOf({ event: 'bounce', type: 'blocked' }), 'refused');
  for (const event of ['open', 'click', 'constructor', undefined]) assert.equal(stateOf({ event }), null);
  assert.ok(RANK.bounced > RANK.delivered && RANK.delivered > RANK.refused);
});

test('the settings check names what is missing or wrong, and never a value', () => {
  assert.deepEqual(inspect('email'), { ready: false, missing: ['SENDGRID_API_KEY', 'ADMIN_EMAIL', 'MAIL_FROM'], problems: [] });
  Object.assign(process.env, { SENDGRID_API_KEY: 'secret-value', ADMIN_EMAIL: 'a@example.test', MAIL_FROM: 'Wild Safari' });
  const found = inspect('email');
  assert.equal(found.ready, true);
  assert.equal(found.problems.length, 2);
  assert.ok(!JSON.stringify(found).includes('secret-value'));
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  assert.ok(publicKey(pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')));
  assert.ok(publicKey(pair.publicKey.export({ format: 'pem', type: 'spki' })));
  assert.equal(publicKey('nonsense'), null);
});
