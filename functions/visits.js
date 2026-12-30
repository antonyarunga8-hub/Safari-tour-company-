/**
 * Visitor totals for the website. Off until an administrator turns it on, and a visitor is counted only
 * after saying yes. Nothing here identifies a person: no address, no number per visitor, only daily totals.
 */
const { onCall } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { guarded, requireStaff } = require('./lib/access');
const { PUBLIC_CALL } = require('./lib/publicCall');
const { clientIp, consume } = require('./lib/rateLimit');
const { isDate } = require('./lib/fields');
const { ValidationError } = require('./lib/validation');
const { today, instant, addDays } = require('./lib/dates');

const db = admin.firestore();
/** Private pages, such as a customer's trip, are never counted. */
const PAGES = ['home', 'packages', 'package-detail', 'destinations', 'destination', 'gallery', 'reviews', 'about', 'contact', 'faq', 'partners', 'page'];
const SOURCES = ['direct', 'google', 'bing', 'duckduckgo', 'yahoo', 'instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'x', 'whatsapp', 'email', 'website', 'other_site'];
const STEPS = ['request_opened', 'request_sent'];
/** Several documents a day, because one can take only about one change a second. */
const SHARDS = 5;

const cached = (load, ms = 300000) => {
  let value; let until = 0;
  return async () => {
    if (Date.now() > until) { value = await load(); until = Date.now() + (process.env.FUNCTIONS_EMULATOR === 'true' || process.env.FIRESTORE_EMULATOR_HOST ? 0 : ms); }
    return value;
  };
};
const switchedOn = cached(async () => ((await db.doc('settings/site').get()).data() || {}).visitorStats === true, 60000);
// Only names that exist are counted, so nobody can fill the totals with invented ones.
const campaigns = cached(async () => new Set((await db.collection('campaigns').select().get()).docs.map((d) => d.id)));
const safaris = cached(async () => new Set((await db.collection('packages').select('slug').get()).docs.map((d) => d.get('slug') || d.id.replace(/^package-/, ''))));

exports.countVisit = onCall(PUBLIC_CALL, guarded('countVisit', async (request) => {
  const { consent, page, safari, first, source, campaign, device, step } = request.data || {};
  const agent = String((request.rawRequest && request.rawRequest.headers && request.rawRequest.headers['user-agent']) || '');
  if (consent !== true || !PAGES.includes(page) || (step !== undefined && !STEPS.includes(step)) || /bot\b|crawl|spider|slurp|preview/i.test(agent)) return { counted: false };
  if (!(await switchedOn())) return { counted: false };
  if (!(await consume(db, [{ key: `visit:ip:${clientIp(request.rawRequest)}`, max: 200 }]))) return { counted: false };

  const one = FieldValue.increment(1);
  const date = today();
  const totals = { date };
  if (step) totals.steps = { [step]: one };
  else {
    totals.views = one;
    totals.pages = { [page]: one };
    if (page === 'package-detail' && typeof safari === 'string' && (await safaris()).has(safari)) totals.safaris = { [safari]: one };
    if (first === true) {
      totals.visits = one;
      totals.sources = { [SOURCES.includes(source) ? source : 'other_site']: one };
      totals.devices = { [device === 'phone' ? 'phone' : 'computer']: one };
      if (typeof campaign === 'string' && (await campaigns()).has(campaign)) totals.campaigns = { [campaign]: one };
    }
  }
  await db.collection('visitStats').doc(`${date}_${Math.floor(Math.random() * SHARDS)}`).set(totals, { merge: true });
  return { counted: true };
}));

/**
 * Website requests per campaign and source, as totals only: marketing staff do not see customer details.
 * `from` and `to` limit it to requests received on those days.
 */
exports.campaignReport = onCall(guarded('campaignReport', async (request) => {
  requireStaff(request, 'marketing');
  const { from, to } = request.data || {};
  for (const [name, value] of [['from', from], ['to', to]]) if (value !== undefined && value !== null && !isDate(value)) throw new ValidationError(name, 'Choose a valid date.');
  const [report, channels] = [{}, {}];
  const total = { leads: 0, tagged: 0, won: 0, wonUsd: 0 };
  const add = (row, { stage, valueUsd }) => {
    row.leads++;
    if (stage !== 'won') return;
    row.won++;
    row.wonUsd += valueUsd || 0;
  };
  const count = (group, key, lead) => add(group[key] = group[key] || { leads: 0, won: 0, wonUsd: 0 }, lead);
  const [start, end] = [from ? instant(from, 0) : 0, to ? instant(addDays(to, 1), 0) : Infinity];
  for (const doc of (await db.collection('leads').get()).docs) {
    const lead = doc.data();
    const created = lead.createdAt && lead.createdAt.toMillis ? lead.createdAt.toMillis() : 0;
    if (created < start || created >= end) continue;
    if (['website_inquiry', 'website_booking'].includes(lead.source)) add(total, lead);
    if (lead.campaign || lead.channel) total.tagged++;
    if (lead.campaign) count(report, lead.campaign, lead);
    if (lead.channel) count(channels, lead.channel, lead);
  }
  return { report, channels, total };
}));
