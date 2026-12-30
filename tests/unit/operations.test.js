const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { clean, phoneDigits, isDate } = require('../../functions/lib/fields');
const { RECORDS, FUNCTIONS, AUTOMATION_RULES, customerId, verificationChecks } = require('../../functions/lib/records');
const { build } = require('../../functions/data/marketing-plan');
const templates = require('../../functions/data/message-templates');
const whatsapp = require('../../functions/lib/whatsapp');
const { today, addDays } = require('../../functions/lib/dates');
const mail = require('../../functions/lib/email');
const { priceExtras, extrasTotal, dateProblem } = require('../../functions/lib/booking');
const { validateInquiry } = require('../../functions/lib/validation');

afterEach(() => { for (const key of Object.keys(process.env)) if (/^(WHATSAPP_|SENDGRID|MAIL_FROM|ADMIN_EMAIL)/.test(key)) delete process.env[key]; });

test('phone numbers written differently are the same phone', () => {
  for (const value of ['0702 398 699', '+254 702-398-699', '254702398699', '00254702398699']) assert.equal(phoneDigits(value), '254702398699');
  assert.equal(customerId({ phone: '0702398699' }), customerId({ phone: '+254702398699' }));
  assert.notEqual(customerId({ email: 'a@example.test' }), customerId({ email: 'b@example.test' }));
});

test('clean refuses unknown fields, bad values and missing required ones', () => {
  const { fields } = RECORDS.customers;
  assert.throws(() => clean(fields, { name: 'A', isAdmin: true }, true), /cannot be changed/);
  assert.throws(() => clean(fields, {}, true), /Name is required/);
  assert.throws(() => clean(fields, { name: '   ' }, true), /required/);
  assert.throws(() => clean(fields, { name: 'A', phone: 'call me' }, true), /valid phone/);
  assert.deepEqual(clean(fields, { country: '' }, false), { country: '' });
  assert.throws(() => clean(RECORDS.pages.fields, { heroImage: 'javascript:alert(1)' }, false), /photo/);
  assert.throws(() => clean(RECORDS.suppliers.fields, { website: 'http://x.test' }, false), /https/);
});

test('dates are real calendar dates in Nairobi time', () => {
  assert.equal(isDate('2027-02-30'), false);
  assert.equal(isDate('2028-02-29'), true);
  assert.equal(today(Date.parse('2027-01-01T22:30:00Z')), '2027-01-02');
  assert.equal(addDays('2027-02-27', 3), '2027-03-02');
});

test('the marketing plan is eight complete weeks of valid drafts', () => {
  const records = build('2027-01-04');
  const items = records.filter(([type]) => type === 'contentItems').map(([, , data]) => data);
  assert.equal(items.length, 64);
  assert.equal(new Set(records.map(([, id]) => id)).size, records.length);
  assert.equal(new Set(items.map((i) => i.caption)).size, 64, 'every caption is written separately');
  assert.equal(items.map((i) => i.scheduledDate).sort().at(-1), '2027-02-26');
  const campaigns = Object.fromEntries(records.filter(([type]) => type === 'campaigns').map(([, id, data]) => [id, data]));
  for (const item of items) {
    const campaign = campaigns[item.campaignId];
    assert.ok(item.scheduledDate >= campaign.startDate && item.scheduledDate <= campaign.endDate);
    assert.equal(item.status, 'draft');
    assert.deepEqual(item.metrics, {});
    for (const field of ['theme', 'audience', 'callToAction', 'brief', 'creative', 'format', 'imageUrl']) assert.ok(item[field], `${item.title}: ${field}`);
    assert.ok(item.copyDue < item.visualDue && item.visualDue < item.scheduledDate);
    assert.doesNotMatch(item.caption, /guarantee|\$|USD|award/i);
  }
  for (const [type, , data] of records) {
    const input = Object.fromEntries(Object.entries(data).filter(([key]) => RECORDS[type].fields[key]));
    const saved = clean(RECORDS[type].fields, input, true);
    for (const [field, value] of Object.entries(input)) assert.deepEqual(saved[field], value, field);
  }
});

test('every automation rule can be paused, and nothing else can', () => {
  const { RULES } = require('../../functions/lib/automation');
  const others = ['scheduled_content', 'review_emails', 'task_digest', 'daily_summary'];
  assert.deepEqual([...Object.keys(RULES), ...others].sort(), [...AUTOMATION_RULES].sort());
});

test('starter questions are valid drafts', () => {
  for (const { id, ...faq } of require('../../functions/data/faqs')) assert.ok(clean(RECORDS.faqs.fields, { ...faq, status: 'draft' }, true).answer, id);
});

test('extras are priced on the server, per person or per group', () => {
  const pkg = { extras: [{ name: 'Balloon', priceUsd: 450, per: 'person' }, { name: 'Private vehicle', priceUsd: 300, per: 'group' }] };
  const extras = priceExtras(pkg, ['Balloon', 'Private vehicle'], 3);
  assert.equal(extrasTotal(extras), 1650);
  assert.deepEqual(priceExtras(pkg, ['Invented'], 1), [null]);
});

test('closed dates and full safaris are refused', () => {
  const trip = { startDate: '2027-05-10', endDate: '2027-05-14', guests: 2 };
  assert.equal(dateProblem({}, trip, []), null);
  assert.ok(dateProblem({ unavailable: [{ from: '2027-05-14', to: '2027-05-20' }] }, trip, []));
  assert.equal(dateProblem({ unavailable: [{ from: '2027-05-15', to: '2027-05-20' }] }, trip, []), null);
  const taken = [{ startDate: '2027-05-12', endDate: '2027-05-16', guests: 5 }];
  assert.ok(dateProblem({ capacity: 6 }, trip, taken));
  assert.equal(dateProblem({ capacity: 7 }, trip, taken), null);
});

test('messages escape what customers typed', () => {
  const booking = { reference: 'R', type: 'quote', packageTitle: 'T', guests: 1, totalPrice: 5, customer: { name: '<b>x</b>', email: 'a@example.test' }, quote: { message: '<script>1</script>', validUntil: '2027-01-01' } };
  const { html } = mail.quoteSent(booking, 'https://example.test/trip.html#a.b');
  assert.ok(!html.includes('<script>') && !html.includes('<b>x'));
  assert.match(html, /trip\.html#a\.b/);
});

test('starter replies are valid', () => {
  for (const { id, ...template } of templates) {
    assert.match(id, /^[a-z-]+$/);
    assert.ok(clean(RECORDS.messageTemplates.fields, template, true).body);
  }
});

test('starter destinations are valid drafts that could be published', () => {
  for (const { id, ...place } of require('../../functions/data/destinations')) {
    const saved = clean(RECORDS.destinations.fields, { ...place, status: 'draft' }, true);
    for (const [field, value] of Object.entries(place)) assert.deepEqual(saved[field], value, `${id}.${field}`);
  }
});

test('the portal offers the same steps and values as the server', async () => {
  const options = await import('../../admin/src/lib/options.js');
  for (const [type, steps] of Object.entries(options.STEPS)) assert.deepEqual(steps, RECORDS[type].steps, type);
  const pairs = [[options.CONTENT_STATUS, 'contentItems', 'status'], [options.SUPPLIER_STATUS, 'suppliers', 'status'], [options.SUPPLIER_TYPES, 'suppliers', 'type'], [options.LEAD_STAGES, 'leads', 'stage'], [options.LEAD_SOURCES, 'leads', 'source'], [options.CHANNELS, 'contentItems', 'channel'], [options.CARE_STATUS, 'conversations', 'status'], [options.TEMPLATE_CATEGORIES, 'messageTemplates', 'category'], [options.TASK_STATUS, 'tasks', 'status'], [options.OBJECTIVES, 'campaigns', 'objective'], [options.SERVICE_STATUS, 'bookingServices', 'status'], [options.AREAS, 'tasks', 'area'], [options.FAQ_TOPICS, 'faqs', 'topic'], [options.PROFILE_KINDS, 'teamProfiles', 'kind'], [options.CONSENT, 'media', 'peopleConsent'], [options.LICENCES, 'media', 'licence'], [options.RULES, 'automationSettings', 'pausedRules']];
  for (const [labels, type, field] of pairs) assert.deepEqual(Object.keys(labels).sort(), [...RECORDS[type].fields[field].of].sort(), `${type}.${field}`);
  assert.deepEqual(Object.keys(options.ROLES).sort(), Object.keys(require('../../functions/lib/access').ROLES).sort());
  assert.deepEqual(Object.keys(options.FUNCTIONS), FUNCTIONS);
  assert.deepEqual(Object.keys(options.SUPPLIER_CHECKS), RECORDS.suppliers.fields.checks.keys);
  for (const type of ['accommodation', 'camp', 'guide']) assert.deepEqual(options.verificationChecks(type), verificationChecks(type));
});

test('only lodges need a site visit', () => {
  assert.ok(verificationChecks('accommodation').includes('siteVisit'));
  assert.ok(!verificationChecks('guide').includes('siteVisit'));
});

test('WhatsApp stays off without credentials and rejects forged webhooks', () => {
  assert.equal(whatsapp.canSend(), false);
  assert.equal(whatsapp.validSignature(Buffer.from('{}'), 'sha256=00'), false);
  assert.equal(whatsapp.validChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': '' }), false);
  process.env.WHATSAPP_APP_SECRET = 'unit-secret';
  process.env.WHATSAPP_VERIFY_TOKEN = 'unit-token';
  const body = Buffer.from('{"a":1}');
  const signature = `sha256=${crypto.createHmac('sha256', 'unit-secret').update(body).digest('hex')}`;
  assert.equal(whatsapp.validSignature(body, signature), true);
  assert.equal(whatsapp.validSignature(Buffer.from('{"a":2}'), signature), false);
  assert.equal(whatsapp.validSignature(body, undefined), false);
  assert.equal(whatsapp.validChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'unit-token' }), true);
  assert.equal(whatsapp.validChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'other' }), false);
});

test('a refused or unreachable WhatsApp request is never reported as sent', async () => {
  process.env.WHATSAPP_ACCESS_TOKEN = 't';
  process.env.WHATSAPP_PHONE_NUMBER_ID = '1';
  const reply = (ok, status, json) => async () => ({ ok, status, json: async () => json });
  assert.deepEqual(await whatsapp.sendText('254700', 'Hi', reply(true, 200, { messages: [{ id: 'wamid.1' }] })), { ok: true, messageId: 'wamid.1' });
  assert.equal((await whatsapp.sendText('254700', 'Hi', reply(true, 200, {}))).outcome, 'unknown', 'no id means no clear answer');
  assert.deepEqual(await whatsapp.sendText('254700', 'Hi', reply(false, 400, { error: { code: 131047 } })), { ok: false, code: 131047, outcome: 'refused' });
  assert.equal((await whatsapp.sendText('254700', 'Hi', async () => { throw new Error('down'); })).ok, false);
  assert.equal(whatsapp.windowOpen(Date.now() - 23 * 3600000), true);
  assert.equal(whatsapp.windowOpen(Date.now() - 25 * 3600000), false);
  assert.equal(whatsapp.windowOpen(null), false);
});

test('email needs a key and both addresses', async () => {
  process.env.SENDGRID_API_KEY = 'x';
  assert.equal(mail.configured(), false);
  assert.equal((await mail.attempt(mail.taskAssigned({ email: 'a@example.test', name: 'A' }, { title: 'T' }))).result, 'not_configured');
});

test('campaign tags are kept when valid and dropped when not', () => {
  const inquiry = { name: 'Alice', email: 'a@example.test', subject: 'custom', message: 'I would like a safari in July.' };
  assert.deepEqual(validateInquiry({ ...inquiry, attribution: { campaign: 'Plan-1', source: '<script>' } }).attribution, { campaign: 'plan-1' });
  assert.equal('attribution' in validateInquiry({ ...inquiry, attribution: { campaign: { a: 1 } } }), false);
});
