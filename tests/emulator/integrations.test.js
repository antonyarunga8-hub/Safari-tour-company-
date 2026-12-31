/** Email and WhatsApp reliability. Only the two providers are replaced; the rest is the running system. */
const { test, before, beforeEach, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9299';
const PROJECT = 'demo-wild-safari';
process.env.GCLOUD_PROJECT = PROJECT;
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = admin.firestore();
const sgMail = require('../../functions/node_modules/@sendgrid/mail');
const outbox = require('../../functions/lib/outbox');
const { sendMail } = require('../../functions/lib/health');
const integrations = require('../../functions/integrations');
const care = require('../../functions/care');
const { eraseCustomer } = require('../../functions/customers');
const { saveRecord } = require('../../functions/operations');

const read = async (path) => (await db.doc(path).get()).data();
const as = (role) => ({ uid: role, token: role === 'admin' ? { admin: true } : { roles: [role] } });
const run = (fn, data, role) => fn.run({ data, auth: role ? as(role) : undefined, rawRequest: {} });
const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const realFetch = global.fetch;
const realSend = sgMail.send;
const connectEmail = () => Object.assign(process.env, {
  SENDGRID_API_KEY: 'SG.emulator-only', ADMIN_EMAIL: 'team@example.test', MAIL_FROM: 'from@example.test',
  SENDGRID_WEBHOOK_PUBLIC_KEY: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
});
let sent = [];
const sendgrid = (code) => { sgMail.send = async (message) => { if (code) throw Object.assign(new Error('no'), { code }); sent.push(message); return [{ headers: { 'x-message-id': `sg${sent.length}` } }]; }; };

before(() => { sgMail.setApiKey('SG.emulator-only'); });
after(() => db.terminate());
beforeEach(async () => {
  sent = [];
  await fetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await db.doc('staff/sales').set({ name: 'Sales', email: 'sales@example.test', roles: ['sales'], active: true });
});
afterEach(() => {
  global.fetch = realFetch;
  sgMail.send = realSend;
  for (const key of Object.keys(process.env)) if (/^(WHATSAPP_|SENDGRID|MAIL_FROM|ADMIN_EMAIL)/.test(key)) delete process.env[key];
});

const answerOf = async (fn, { body, headers = {}, method = 'POST' }) => {
  const rawBody = Buffer.from(JSON.stringify(body));
  const answer = {};
  const res = { status(code) { answer.status = code; return res; }, type() { return res; }, send() { return res; }, on() {}, setHeader() {}, getHeader() {} };
  const given = typeof headers === 'function' ? headers(rawBody) : headers;
  await fn({ method, query: {}, rawBody, body, headers: {}, get: (name) => given[name.toLowerCase()] }, res);
  return answer.status;
};
const signed = (rawBody, key = pair.privateKey) => {
  const timestamp = '1799999999';
  return {
    'x-twilio-email-event-webhook-timestamp': timestamp,
    'x-twilio-email-event-webhook-signature': crypto.sign('sha256', Buffer.concat([Buffer.from(timestamp), rawBody]), key).toString('base64'),
  };
};
const report = (...events) => answerOf(integrations.emailWebhook, { body: events, headers: signed });
const message = { to: 'guest@example.test', subject: 'Your quote', html: 'private link' };
const about = (id) => ({ id, kind: 'quote', area: 'sales', relatedType: 'bookings', relatedId: 'b1' });

test('email: accepted is not delivered, and the same reason is sent once', async () => {
  assert.equal(await sendMail(message, about('q1')), 'not_configured');
  assert.equal((await db.collection('emails').get()).size, 0);
  connectEmail();
  sendgrid();
  assert.deepEqual(await Promise.all([sendMail(message, about('q1')), sendMail(message, about('q1'))]).then((r) => r.filter((x) => x === 'failed')), []);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].customArgs.mailId, 'q1');
  assert.equal((await read('emails/q1')).state, 'accepted');
  assert.equal(await read('emailContents/q1'), undefined, 'the text is not kept');
  assert.equal(await report({ event: 'delivered', mailId: 'q1', timestamp: 1799999999 }), 200);
  assert.equal((await read('emails/q1')).state, 'delivered');
  await report({ event: 'deferred', mailId: 'q1' }, { event: 'open', mailId: 'q1' }, { event: 'delivered', mailId: 'unknown' }, null);
  assert.equal((await read('emails/q1')).state, 'delivered', 'late and unknown reports change nothing');
});

test('email: a bounce becomes a task and stops further email to the address', async () => {
  connectEmail();
  sendgrid();
  await sendMail(message, about('q2'));
  await report({ event: 'bounce', type: 'bounce', mailId: 'q2', reason: '550 guest@example.test does not exist' });
  const bounced = await read('emails/q2');
  assert.deepEqual([bounced.state, bounced.reason], ['bounced', '550 (address) does not exist']);
  assert.equal((await read('tasks/email_problem_q2')).relatedId, 'b1');
  assert.equal(await sendMail({ ...message, to: 'Guest@example.test' }, about('q3')), 'blocked');
  assert.equal(sent.length, 1);
  assert.equal((await read('emails/q3')).state, 'dropped');
  await assert.rejects(run(integrations.emailAction, { action: 'allow', email: 'guest@example.test' }, 'sales'), /role|permission/i);
  await run(integrations.emailAction, { action: 'allow', email: 'guest@example.test' }, 'manager');
  assert.equal(await sendMail(message, about('q4')), 'sent');
});

test('email: temporary failures are tried again and then reported', async () => {
  connectEmail();
  sendgrid(503);
  assert.equal(await sendMail(message, about('q5')), 'queued');
  assert.equal((await read('emails/q5')).state, 'retry');
  assert.deepEqual(await outbox.retryEmails(db), { sent: 0, queued: 0, failed: 0 }, 'not due yet');
  sendgrid();
  const later = Date.now() + 3600000;
  const both = await Promise.all([outbox.retryEmails(db, later), outbox.retryEmails(db, later)]);
  assert.equal(both[0].sent + both[1].sent, 1);
  assert.equal(sent.length, 1, 'two schedulers send it once');
  sendgrid(503);
  await sendMail(message, about('q6'));
  for (let day = 1; day <= 5; day++) await outbox.retryEmails(db, Date.now() + day * 86400000);
  assert.equal((await read('emails/q6')).state, 'failed');
  assert.ok(await read('tasks/email_problem_q6'));
  sendgrid(400);
  assert.equal(await sendMail(message, about('q7')), 'failed', 'a clear refusal is not repeated');
  sendgrid();
  assert.deepEqual(await run(integrations.emailAction, { action: 'again', id: 'q7' }, 'sales'), { result: 'sent' });
  await assert.rejects(run(integrations.emailAction, { action: 'again', id: 'q7' }, 'sales'), /cannot be sent again/);
  await assert.rejects(run(integrations.emailAction, { action: 'again', id: 'q7' }, 'content'));
});

test('email: old news about a booking is not sent after newer news', async () => {
  connectEmail();
  sendgrid(503);
  const later = Date.now() + 3600000;
  const booking = (id, kind) => ({ id, kind, area: 'sales', relatedType: 'bookings', relatedId: 'b1' });
  await db.doc('bookings/b1').set({ status: 'confirmed' });
  assert.equal(await sendMail(message, booking('booking_b1_confirmed', 'booking_status')), 'queued');
  await db.doc('bookings/b1').set({ status: 'cancelled' });
  assert.equal(await sendMail(message, booking('booking_b1_cancelled', 'booking_status')), 'queued');
  await db.doc('bookings/b2').set({ status: 'pending', quote: { status: 'sent', version: 2 } });
  for (const version of [1, 2]) await sendMail(message, { ...booking(`quote_b2_${version}`, 'quote'), relatedId: 'b2' });
  sendgrid();
  assert.equal((await outbox.retryEmails(db, later)).sent, 2);
  assert.deepEqual(sent.map((m) => m.customArgs.mailId).sort(), ['booking_b1_cancelled', 'quote_b2_2']);
  const old = await read('emails/booking_b1_confirmed');
  assert.deepEqual([old.state, /newer news/.test(old.reason)], ['failed', true]);
  assert.equal(await read('emailContents/booking_b1_confirmed'), undefined);
  await assert.rejects(run(integrations.emailAction, { action: 'again', id: 'quote_b2_1' }, 'sales'), /cannot be sent again/);
});

test('email: erasing a person also removes team alerts and emails to an older address', async () => {
  connectEmail();
  sendgrid(503);
  await db.doc('customers/c9').set({ name: 'Ann', email: 'ann@example.test' });
  await db.doc('leads/inquiry_i9').set({ customerId: 'c9', inquiryId: 'i9', title: 'Ann' });
  const about9 = { area: 'staff', kind: 'team_alert', relatedType: 'leads', relatedId: 'inquiry_i9' };
  await sendMail({ ...message, to: 'team@example.test' }, { ...about9, id: 'inquiry_i9_team' });
  await sendMail({ ...message, to: 'an@example.test' }, { ...about9, area: 'sales', kind: 'inquiry_received', id: 'inquiry_i9' });
  await run(eraseCustomer, { customerId: 'c9', confirmName: 'Ann' }, 'admin');
  for (const name of ['emails', 'emailContents']) assert.equal((await db.collection(name).get()).size, 0, name);
});

test('email: reports without SendGrid\'s signature are refused', async () => {
  const events = [{ event: 'delivered', mailId: 'q8' }];
  assert.equal(await answerOf(integrations.emailWebhook, { body: events, headers: signed }), 503);
  connectEmail();
  sendgrid();
  await sendMail(message, about('q8'));
  const stranger = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  assert.equal(await answerOf(integrations.emailWebhook, { body: events }), 403);
  assert.equal(await answerOf(integrations.emailWebhook, { body: events, headers: (raw) => signed(raw, stranger.privateKey) }), 403);
  assert.equal(await answerOf(integrations.emailWebhook, { body: events, headers: () => signed(Buffer.from('[]')) }), 403);
  assert.equal((await read('emails/q8')).state, 'accepted');
});

const FROM = '254700000077';
const connectWhatsapp = async (hoursAgo = 1) => {
  Object.assign(process.env, { WHATSAPP_APP_SECRET: 's', WHATSAPP_VERIFY_TOKEN: 'v', WHATSAPP_ACCESS_TOKEN: 'a', WHATSAPP_PHONE_NUMBER_ID: '111' });
  await db.doc('customers/c1').set({ name: 'Wa Person', phone: `+${FROM}`, phoneDigits: FROM, email: 'wa@example.test' });
  await db.doc(`conversations/wa_${FROM}`).set({ customerId: 'c1', customerName: 'Wa Person', phoneDigits: FROM, status: 'waiting_staff', lastInboundAt: new Date(Date.now() - hoursAgo * 3600000) });
};
let posts = [];
const meta = (status, body) => { global.fetch = (url, options) => { if (!String(url).startsWith('https://graph.facebook.com/')) return realFetch(url, options); posts.push(JSON.parse(options.body)); return status ? Promise.resolve({ ok: status < 400, status, json: async () => body }) : Promise.reject(new Error('lost')); }; };
const status = (value) => {
  const body = { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111' }, statuses: [value] } }] }] };
  return answerOf(care.whatsappWebhook, { body, headers: (raw) => ({ 'x-hub-signature-256': `sha256=${crypto.createHmac('sha256', 's').update(raw).digest('hex')}` }) });
};
const messages = async () => (await db.collection(`conversations/wa_${FROM}/messages`).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const reply = (over = {}) => run(care.careMessage, { customerId: 'c1', mode: 'send', body: 'Hello', requestId: 'request-0001', ...over }, 'sales');

test('WhatsApp: one request is one message, and a report may come first', async () => {
  await connectWhatsapp();
  posts = [];
  meta(200, { messages: [{ id: 'wamid.X' }] });
  await status({ id: 'wamid.X', status: 'delivered', timestamp: '1799999999' });
  const both = await Promise.all([reply(), reply()]);
  assert.equal(posts.length, 1);
  assert.equal(both.filter((r) => r.repeated).length, 1);
  const [only, ...others] = await messages();
  assert.equal(others.length, 0);
  assert.equal(only.delivery, 'delivered', 'the early report was kept');
  assert.equal((await db.collection('whatsappStatuses').get()).size, 0);
  assert.equal((await db.collection('auditLogs').where('action', '==', 'whatsapp.send').get()).docs[0].data().target, 'conversations/wa_hidden');
});

test('WhatsApp: a lost answer is never repeated by itself', async () => {
  await connectWhatsapp();
  posts = [];
  meta(null);
  const result = await reply();
  assert.equal(result.delivery, 'unknown');
  assert.match(result.notice, /Look in WhatsApp/);
  await care.retryMessages(db, Date.now() + 3600000);
  assert.equal(posts.length, 1);
  assert.equal((await reply()).delivery, 'unknown');
  await assert.rejects(reply({ body: 'Other words' }), /already handled/, 'changed words are never shown as sent');
  assert.equal(posts.length, 1);
  meta(200, { messages: [{ id: 'wamid.Y' }] });
  const [{ id }] = await messages();
  assert.equal((await run(care.careMessage, { customerId: 'c1', mode: 'again', messageId: id }, 'sales')).delivery, 'accepted');
  await assert.rejects(run(care.careMessage, { customerId: 'c1', mode: 'again', messageId: id }, 'sales'), /not waiting/);
});

test('WhatsApp: busy means later, failed means a task', async () => {
  await connectWhatsapp();
  meta(400, { error: { code: 130429 } });
  assert.equal((await reply()).delivery, 'retry');
  meta(200, { messages: [{ id: 'wamid.Z' }] });
  assert.equal((await care.retryMessages(db)).accepted, 1);
  assert.equal((await read(`conversations/wa_${FROM}`)).status, 'waiting_customer');
  await status({ id: 'wamid.Z', status: 'failed', timestamp: '1799999999', errors: [{ code: 131026 }] });
  const [failed] = await messages();
  assert.deepEqual([failed.delivery, failed.failureCode], ['failed', 131026]);
  assert.equal((await read(`conversations/wa_${FROM}`)).status, 'waiting_staff');
  assert.equal((await read(`tasks/whatsapp_failed_${failed.id}`)).relatedId, `wa_${FROM}`);
  await status({ id: 'wamid.Z', status: 'sent', timestamp: '1799999999' });
  assert.equal((await messages())[0].delivery, 'failed', 'a late "sent" does not hide the failure');
});

test('WhatsApp: after 24 hours only a template approved by us and by Meta', async () => {
  await connectWhatsapp(30);
  posts = [];
  meta(200, { messages: [{ id: 'wamid.T' }] });
  const words = 'Hello {name}, your trip on {date} is ready, {name}.';
  const save = (data, role, id) => run(saveRecord, { type: 'messageTemplates', data, ...(id ? { id } : {}) }, role);
  const { id } = await save({ name: 'Trip', channel: 'whatsapp', category: 'pre_travel', body: words }, 'sales');
  const send = (values) => run(care.careMessage, { customerId: 'c1', mode: 'template', templateId: id, values, requestId: `request-${Math.random().toString(16).slice(2, 10)}` }, 'sales');
  await assert.rejects(reply(), /24 hours/);
  await assert.rejects(send({ date: '3 May' }), /not approved/);
  await save({ approved: true }, 'manager', id);
  await assert.rejects(send({ date: '3 May' }), /Meta has not approved/);
  await assert.rejects(save({ metaApproved: true }, 'manager', id), /name and language/);
  await save({ metaName: 'trip_ready', metaLanguage: 'en' }, 'sales', id);
  await assert.rejects(save({ metaApproved: true }, 'sales', id), /Only a manager/);
  await save({ metaApproved: true }, 'manager', id);
  await save({ metaName: 'another_template' }, 'sales', id);
  assert.equal((await read(`messageTemplates/${id}`)).metaApproved, false, 'another template at Meta needs a new approval');
  await save({ metaName: 'trip_ready', metaApproved: true }, 'manager', id);
  await assert.rejects(send({}), /Fill in "date"/);
  assert.equal((await send({ date: '{name}' })).delivery, 'accepted');
  assert.deepEqual(posts.at(-1).template.components[0].parameters.map((p) => p.text), ['Wa', '{name}']);
  assert.equal((await messages())[0].body, 'Hello Wa, your trip on {name} is ready, Wa.');
  await save({ body: `${words} New.` }, 'manager', id);
  await assert.rejects(send({ date: '3 May' }), /not approved/, 'new words need new approvals');
});

test('erasing a customer also removes the emails to them', async () => {
  connectEmail();
  sendgrid(503);
  await db.doc('customers/e1').set({ name: 'Ann Test', email: 'guest@example.test', phone: '' });
  await sendMail(message, about('q9'));
  await run(eraseCustomer, { customerId: 'e1', confirmName: 'Ann Test' }, 'admin');
  assert.deepEqual([await read('emails/q9'), await read('emailContents/q9'), await read('customers/e1')], [undefined, undefined, undefined]);
});

test('connections: staff see on or off, administrators see what is missing', async () => {
  assert.equal((await run(integrations.integrationStatus, {}, 'sales')).details, undefined);
  assert.deepEqual((await run(integrations.integrationStatus, {}, 'admin')).details.emailTracking.missing, ['SENDGRID_WEBHOOK_PUBLIC_KEY']);
  await assert.rejects(run(integrations.checkConnections, {}, 'manager'));
  assert.deepEqual(await run(integrations.checkConnections, {}, 'admin'), { email: { ok: null, detail: 'Not set up.' }, whatsapp: { ok: null, detail: 'Not set up.' } });
});
