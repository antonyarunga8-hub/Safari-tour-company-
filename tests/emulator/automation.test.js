/** Every automation rule on its own: it acts once, can be paused, and a failure is kept, retried and reported. */
const { test, before, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8280';
const PROJECT = 'demo-wild-safari';
process.env.GCLOUD_PROJECT = PROJECT;
const admin = require('../../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = admin.firestore();
// The email service is replaced here, so nothing leaves this computer.
const sendgrid = require('../../functions/node_modules/@sendgrid/mail');
const { RULES, runDaily, runHourly } = require('../../functions/lib/automation');
const { retryEmails } = require('../../functions/lib/outbox');
const { publishDue } = require('../../functions/content');
const { dailyAutomation } = require('../../functions/operations');
const { addDays, instant, today } = require('../../functions/lib/dates');

const DATE = today();
const NOW = instant(DATE, 10);
const ago = (days) => new Date(NOW - days * 86400000);
const EMAIL = { SENDGRID_API_KEY: 'SG.test-only', ADMIN_EMAIL: 'office@example.test', MAIL_FROM: 'office@example.test' };
const OTHER = ['scheduled_content', 'review_emails', 'task_digest', 'daily_summary'];
const NAMES = [...Object.keys(RULES), ...OTHER];
let mails;
const realSend = sendgrid.send;

// The emulator also runs the "new booking" trigger, which can finish after its test. Its reply tasks and notices are not the rules' work.
const fromTrigger = (d) => /answer_booking_/.test(`${d.id} ${d.data().link || ''}`);
const all = async (name) => (await db.collection(name).get()).docs.filter((d) => !fromTrigger(d)).map((d) => ({ id: d.id, ...d.data() }));
const read = async (path) => (await db.doc(path).get()).data();
const run = (over = {}) => runDaily(db, { trigger: 'schedule', now: NOW, ...over });
const settings = (data) => db.doc('settings/automation').set({ salesUid: 'sales', suppliersUid: 'buyer', marketingUid: 'writer', managerUid: 'manager', retentionMonths: 24, reviewRequestEmail: true, dailySummaryEmail: true, ...data });

const accept = async (message) => { mails.push(message); };
before(() => { sendgrid.send = accept; });
after(() => { sendgrid.send = realSend; return db.terminate(); });
// A failed test must not leave its stand-in behind for the next one.
afterEach(() => { sendgrid.send = accept; for (const key of Object.keys(EMAIL)) delete process.env[key]; });
beforeEach(async () => {
  mails = [];
  await fetch(`http://127.0.0.1:8280/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  for (const [uid, role] of [['sales', 'sales'], ['buyer', 'suppliers'], ['writer', 'marketing'], ['manager', 'manager']]) await db.doc(`staff/${uid}`).set({ name: uid, email: `${uid}@example.test`, roles: [role], active: true, admin: false });
});

/** One record that must trigger each rule, and one that must not. */
const SCENES = {
  lead_follow_up: [{ 'leads/yes': { title: 'Due', stage: 'qualified', nextFollowUp: DATE, updatedAt: ago(1) }, 'leads/later': { title: 'Later', stage: 'qualified', nextFollowUp: addDays(DATE, 1), updatedAt: ago(1) }, 'leads/won': { title: 'Won', stage: 'won', nextFollowUp: DATE, updatedAt: ago(1) } }, 'sales', 'leads/yes'],
  quiet_lead: [{ 'leads/yes': { title: 'Quiet', stage: 'contacted', nextFollowUp: null, updatedAt: ago(6) }, 'leads/fresh': { title: 'Fresh', stage: 'contacted', nextFollowUp: null, updatedAt: ago(4) } }, 'sales', 'leads/yes'],
  quote_follow_up: [{ 'bookings/yes': { type: 'quote', status: 'pending', totalPrice: 900, reference: 'Q1', updatedAt: ago(4), quote: { status: 'sent', version: 1, validUntil: addDays(DATE, 5) } }, 'bookings/accepted': { type: 'quote', status: 'pending', totalPrice: 900, updatedAt: ago(4), quote: { status: 'accepted', version: 1, validUntil: addDays(DATE, 5) } }, 'bookings/unpriced': { type: 'quote', status: 'pending', totalPrice: null, updatedAt: ago(9) } }, 'sales', 'bookings/yes'],
  quote_expired: [{ 'bookings/yes': { type: 'quote', status: 'pending', totalPrice: 900, reference: 'Q2', updatedAt: ago(1), quote: { status: 'sent', version: 2, validUntil: addDays(DATE, -1) } }, 'bookings/lastday': { type: 'quote', status: 'pending', totalPrice: 900, updatedAt: ago(1), quote: { status: 'sent', version: 1, validUntil: DATE } } }, 'sales', 'bookings/yes'],
  trips: [{ 'bookings/yes': { status: 'confirmed', reference: 'T1', startDate: addDays(DATE, 14), endDate: addDays(DATE, 18) }, 'bookings/far': { status: 'confirmed', startDate: addDays(DATE, 15), endDate: addDays(DATE, 18) }, 'bookings/undated': { status: 'confirmed' } }, 'sales', 'bookings/yes'],
  waiting_conversation: [{ 'conversations/yes': { status: 'waiting_staff', lastMessageAt: ago(1.1), followUpDate: null }, 'conversations/new': { status: 'waiting_staff', lastMessageAt: ago(0.5), followUpDate: null } }, 'sales', 'conversations/yes'],
  escalate_conversation: [{ 'conversations/yes': { status: 'waiting_staff', lastMessageAt: ago(2.1), followUpDate: null, assigneeUid: 'sales' }, 'conversations/new': { status: 'waiting_staff', lastMessageAt: ago(1.5), followUpDate: null } }, 'manager', 'conversations/yes'],
  conversation_follow_up: [{ 'conversations/yes': { status: 'waiting_customer', followUpDate: DATE, lastMessageAt: ago(5) }, 'conversations/done': { status: 'resolved', followUpDate: DATE, lastMessageAt: ago(5) } }, 'sales', 'conversations/yes'],
  supplier_documents: [{ 'suppliers/yes': { name: 'S', status: 'active', licenceExpiry: addDays(DATE, 30), insuranceExpiry: '2099-01-01' }, 'suppliers/new': { name: 'N', status: 'applied', licenceExpiry: DATE } }, 'buyer', 'suppliers/yes'],
  supplier_information: [{ 'suppliers/yes': { name: 'S', status: 'under_review', informationRequest: { status: 'open', askedAt: ago(8) } }, 'suppliers/new': { name: 'N', status: 'under_review', informationRequest: { status: 'open', askedAt: ago(6) } } }, 'buyer', 'suppliers/yes'],
  data_retention: [{ 'customers/yes': { name: 'Old', createdAt: ago(900), updatedAt: ago(900) }, 'customers/booked': { name: 'Booked', createdAt: ago(900), updatedAt: ago(900) }, 'customers/recent': { name: 'Recent', createdAt: ago(900), updatedAt: ago(100) }, 'bookings/old': { status: 'completed', customerId: 'booked' } }, 'manager', null],
  content: [{ 'contentItems/yes': { title: 'Post', status: 'draft', scheduledDate: addDays(DATE, 3) }, 'contentItems/far': { title: 'Far', status: 'draft', scheduledDate: addDays(DATE, 4) }, 'contentItems/out': { title: 'Out', status: 'published', scheduledDate: DATE } }, 'writer', 'contentItems/yes'],
};

test('there are sixteen rules, and the portal lists the same ones', async () => {
  const { RULES: shown } = await import('../../admin/src/lib/options.js');
  assert.equal(NAMES.length, 16);
  assert.deepEqual(Object.keys(shown).sort(), [...NAMES].sort());
});

for (const [name, [records, assignee, target]] of Object.entries(SCENES)) {
  test(`rule ${name}: acts once, on the right record, for the right person, and can be paused`, async () => {
    for (const [path, data] of Object.entries(records)) await db.doc(path).set(data);
    const paused = NAMES.filter((n) => n !== name);
    await settings({ pausedRules: NAMES });
    assert.equal((await run()).tasksCreated, 0, 'paused');
    await settings({ pausedRules: paused });
    const first = await run();
    assert.deepEqual([first.failedRules, first.rules], [[], { [name]: 1 }]);
    const [task] = await all('tasks');
    assert.equal(task.assigneeUid, assignee);
    assert.equal(task.relatedId ? `${task.relatedType}/${task.relatedId}` : null, target);
    assert.equal((await all('notifications')).filter((n) => n.uid === assignee).length, 1);
    await run();
    await run({ now: NOW + 86400000 / 24 });
    assert.equal((await all('tasks')).filter((t) => t.id === task.id).length, 1);
    assert.equal((await all('tasks')).length, 1, 'no repeat');
    assert.equal((await all('notifications')).length, 1, 'no repeated notice');
  });
}
test('each rule in the code has a scene here', () => assert.deepEqual(Object.keys(SCENES).sort(), Object.keys(RULES).sort()));

test('rule review_emails: once per finished trip, and tried again after a failure', async () => {
  Object.assign(process.env, EMAIL);
  const trip = (over) => ({ status: 'completed', packageTitle: 'Safari', endDate: addDays(DATE, -3), customer: { name: 'A', email: 'a@example.test' }, ...over });
  await db.doc('bookings/yes').set(trip());
  await db.doc('bookings/yesterday').set(trip({ endDate: addDays(DATE, -1) }));
  await db.doc('bookings/old').set(trip({ endDate: addDays(DATE, -31) }));
  await db.doc('bookings/erased').set(trip({ customer: { name: 'Erased customer', email: '' } }));
  await settings({ pausedRules: NAMES.filter((n) => n !== 'review_emails') });
  const send = sendgrid.send;
  sendgrid.send = async () => { throw Object.assign(new Error('down'), { code: 500 }); };
  const counts = (over) => ({ sent: 0, queued: 0, failed: 0, blocked: 0, not_configured: 0, ...over });
  // Handed to the hourly retry, which is the only one that writes again.
  assert.deepEqual((await run()).reviewEmails, counts({ queued: 1 }));
  sendgrid.send = send;
  assert.deepEqual((await run()).reviewEmails, counts({ queued: 1 }));
  assert.equal(mails.length, 0);
  assert.deepEqual(await retryEmails(db, Date.now() + 6 * 60000), { sent: 1, queued: 0, failed: 0 });
  assert.deepEqual((await run()).reviewEmails, counts({ sent: 1 }));
  assert.deepEqual((await run()).reviewEmails, counts());
  assert.deepEqual(mails.map((m) => m.to), ['a@example.test']);
  assert.ok((await read('system/integrations')).email.lastFailure, 'the failure is shown in the portal');
  await settings({ reviewRequestEmail: false, pausedRules: [] });
  await db.doc('bookings/new').set(trip());
  await run();
  assert.equal(mails.filter((m) => /How was/.test(m.subject)).length, 1, 'off unless switched on');
});

test('rules task_digest and daily_summary: the right people, totals only', async () => {
  Object.assign(process.env, EMAIL);
  await db.doc('tasks/due').set({ title: 'Due', status: 'open', dueDate: DATE, assigneeUid: 'sales' });
  await db.doc('tasks/later').set({ title: 'Later', status: 'open', dueDate: addDays(DATE, 1), assigneeUid: 'buyer' });
  await db.doc('bookings/b').set({ status: 'pending', customer: { name: 'Private Person', email: 'p@example.test' }, createdAt: ago(0.1) });
  await settings({ pausedRules: NAMES.filter((n) => !['task_digest', 'daily_summary'].includes(n)) });
  const outcome = await run();
  assert.equal(outcome.summary.newBookings, 1);
  assert.deepEqual(mails.map((m) => m.to).sort(), ['manager@example.test', 'sales@example.test']);
  assert.doesNotMatch(JSON.stringify(mails), /Private Person|p@example/);
  mails.length = 0;
  await run({ trigger: 'manual' });
  assert.equal(mails.length, 0, 'a run by hand emails nobody');
});

test('refused emails are reported and tried again, without writing twice to anyone', async () => {
  Object.assign(process.env, EMAIL);
  for (const uid of ['sales', 'buyer']) await db.doc(`tasks/${uid}`).set({ title: 'Due', status: 'open', dueDate: DATE, assigneeUid: uid });
  await settings({ pausedRules: NAMES.filter((n) => n !== 'task_digest'), dailySummaryEmail: false });
  const send = sendgrid.send;
  sendgrid.send = async (message) => { if (message.to.startsWith('buyer')) throw Object.assign(new Error('down'), { code: 500 }); mails.push(message); };
  const first = await runHourly(db, { publishDue, now: NOW });
  assert.deepEqual([first.failedRules, first.digestEmails.sent, first.digestEmails.failed], [['task_digest'], 1, 1]);
  sendgrid.send = send;
  const second = await runHourly(db, { publishDue, now: NOW + 3600000 });
  assert.deepEqual(second.failedRules, []);
  assert.deepEqual(mails.map((m) => m.to), ['sales@example.test', 'buyer@example.test']);
});

test('a publishing fault does not hold back the daily rules', async () => {
  await db.doc('leads/yes').set({ title: 'Due', stage: 'qualified', nextFollowUp: DATE, updatedAt: ago(1) });
  const outcome = await runHourly(db, { publishDue: async () => { throw new Error('broken on purpose'); }, now: NOW });
  assert.equal(outcome.content, 'failed');
  assert.equal(outcome.rules.lead_follow_up, 1);
});

test('rule scheduled_content: publishes at its hour, once, and not while paused', async () => {
  await db.doc('faqs/q').set({ question: 'Q?', answer: 'Old', status: 'published', topic: 'Travel', order: 1 });
  await db.doc('contentDrafts/faqs_q').set({ type: 'faqs', recordId: 'q', label: 'Q?', live: true, state: 'scheduled', publishAt: new Date(NOW - 1000), data: { answer: 'New' }, updatedBy: 'manager', scheduledBy: 'manager' });
  await settings({ enabled: false, pausedRules: ['scheduled_content'] });
  assert.equal((await runHourly(db, { publishDue, now: NOW })).content, 'paused');
  assert.equal((await read('faqs/q')).answer, 'Old');
  await settings({ enabled: false });
  await runHourly(db, { publishDue, now: NOW });
  assert.equal((await read('faqs/q')).answer, 'New');
  assert.equal((await all('contentDrafts')).length, 0);
});

test('one broken rule does not stop the others, is retried alone, and is reported', async () => {
  for (const [path, data] of Object.entries({ ...SCENES.lead_follow_up[0], ...SCENES.trips[0] })) await db.doc(path).set(data);
  await settings();
  const real = RULES.trips;
  try {
    RULES.trips = async () => { throw new Error('broken on purpose'); };
    const first = await runHourly(db, { publishDue, now: NOW });
    assert.deepEqual(first.failedRules, ['trips']);
    assert.equal(first.rules.lead_follow_up, 1);
    assert.equal((await read(`automationRuns/daily_${DATE}`)).state, 'failed');
  } finally {
    RULES.trips = real;
  }
  const retry = await runHourly(db, { publishDue, now: NOW + 3600000 });
  assert.deepEqual(retry.rules, { trips: 1 }, 'only the failed rule runs again');
  const kept = await read(`automationRuns/daily_${DATE}`);
  assert.deepEqual([kept.state, kept.attempts, kept.rules.lead_follow_up, kept.rules.trips], ['done', 2, 1, 1]);
});

test('the deployed schedule runs the same work and fails loudly', async () => {
  assert.deepEqual([dailyAutomation.__endpoint.scheduleTrigger.schedule, dailyAutomation.__endpoint.scheduleTrigger.timeZone], ['0 * * * *', 'Africa/Nairobi']);
  await settings({ runHour: 0 });
  await db.doc('leads/yes').set({ title: 'Due', stage: 'qualified', nextFollowUp: today(), updatedAt: new Date() });
  await dailyAutomation.run({});
  assert.equal((await all('tasks')).length, 1);
  await dailyAutomation.run({});
  assert.equal((await all('tasks')).length, 1);
  await db.recursiveDelete(db.collection('automationRuns'));
  const real = RULES.trips;
  try {
    RULES.trips = async () => { throw new Error('broken on purpose'); };
    await assert.rejects(dailyAutomation.run({}), /Rules failed: trips/);
  } finally {
    RULES.trips = real;
  }
});
