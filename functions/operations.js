/** Business operations: records, team, customer care, suppliers, marketing and automation. */
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');

const { ValidationError, DOC_ID_RE, email } = require('./lib/validation');
const { F, clean, isDate } = require('./lib/fields');
const { SUPPLIER_TYPES, FUNCTIONS } = require('./lib/records');
const { saveRecord } = require('./lib/saveRecord');
const { ROLES, guarded, requireAdmin, requireStaff } = require('./lib/access');
const { today, addDays } = require('./lib/dates');
const { hash } = require('./lib/booking');
const { clientIp, consume } = require('./lib/rateLimit');
const audit = require('./lib/audit');
const mail = require('./lib/email');
const crm = require('./lib/crm');
const { SITE } = require('./lib/links');
const { isLive, RECORDS } = require('./lib/records');
const care = require('./care');
const { retryEmails } = require('./lib/outbox');
const { runDaily, runHourly } = require('./lib/automation');
const { publishDue } = require('./content');
const { sendMail } = require('./lib/health');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const PUBLIC_CALL = { enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' };
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const actorFields = ({ actorUid, actorEmail }) => ({ actorUid, actorEmail });
const idOf = (data, field, label) => {
  if (!data || typeof data[field] !== 'string' || !DOC_ID_RE.test(data[field])) throw new ValidationError(field, `${label} is required.`);
  return data[field];
};

// ---------------------------------------------------------------- Records

exports.saveRecord = onCall(guarded('saveRecord', (request) => saveRecord(requireStaff(request), request.data)));

// ---------------------------------------------------------------- Team

exports.setStaffAccess = onCall(guarded('setStaffAccess', async (request) => {
  const actor = requireAdmin(request);
  const data = request.data || {};
  const address = email(data);
  const input = clean({
    name: F.text('Name', { max: 100 }),
    title: F.text('Job title', { max: 100 }),
    responsibilities: F.text('Responsibilities', { max: 2000, multiline: true }),
    roles: F.list('Roles', { of: Object.keys(ROLES) }),
    functions: F.list('Marketing functions', { of: FUNCTIONS }),
    admin: F.flag('Administrator'),
    active: F.flag('Active', { initial: true }),
  }, Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'email')), true);
  const user = await admin.auth().getUserByEmail(address).catch((error) => {
    if (error.code === 'auth/user-not-found') throw new HttpsError('not-found', 'No account uses that email. Ask them to sign up on the website first.');
    throw error;
  });
  const access = input.active && (input.admin || input.roles.length > 0);
  if (user.uid === actor.actorUid && !(input.active && input.admin)) refuse('You cannot remove your own administrator access.');
  if (input.active && !access) throw new ValidationError('roles', 'Choose at least one role.');
  if (access && !user.emailVerified) refuse('That account has not verified its email address yet.');

  const ref = db.collection('staff').doc(user.uid);
  const before = (await ref.get()).data();
  const claims = { ...user.customClaims, admin: Boolean(access && input.admin), roles: access ? input.roles : [] };
  await admin.auth().setCustomUserClaims(user.uid, claims);
  const had = user.customClaims || {};
  const reduced = (had.admin && !claims.admin) || (had.roles || []).some((r) => !claims.roles.includes(r));
  if (reduced) await admin.auth().revokeRefreshTokens(user.uid);
  const batch = db.batch();
  batch.set(ref, {
    ...input, admin: claims.admin, name: input.name || user.displayName || address, email: address,
    createdAt: (before && before.createdAt) || now(), updatedAt: now(), updatedBy: actor.actorUid,
  });
  batch.set(db.collection('users').doc(user.uid), { role: claims.admin ? 'admin' : access ? 'staff' : 'customer', updatedAt: now() }, { merge: true });
  batch.set(db.collection('auditLogs').doc(), audit.entry({
    ...actorFields(actor), action: access ? 'staff.access' : 'staff.remove', target: `staff/${user.uid}`, details: { email: address, admin: claims.admin, roles: claims.roles },
  }));
  await batch.commit();
  return { uid: user.uid };
}));

// ---------------------------------------------------------------- Customer history and care

exports.logInteraction = onCall(guarded('logInteraction', async (request) => {
  const actor = requireStaff(request, 'sales');
  const data = request.data || {};
  const customerRef = db.collection('customers').doc(idOf(data, 'customerId', 'Customer'));
  const entry = clean({
    channel: F.choice('Channel', { required: true, of: ['phone', 'email', 'whatsapp', 'meeting', 'note'] }),
    direction: F.choice('Direction', { required: true, of: ['in', 'out', 'internal'] }),
    summary: F.text('What happened', { required: true, max: 3000, multiline: true }),
  }, { channel: data.channel, direction: data.direction, summary: data.summary }, true);
  const nextFollowUp = data.nextFollowUp || null;
  if (nextFollowUp && !isDate(nextFollowUp)) throw new ValidationError('nextFollowUp', 'Choose a valid follow-up date.');
  const leadRef = data.leadId ? db.collection('leads').doc(idOf(data, 'leadId', 'Lead')) : null;

  await db.runTransaction(async (tx) => {
    const customer = await tx.get(customerRef);
    const lead = leadRef && (await tx.get(leadRef)).data();
    if (!customer.exists) throw new HttpsError('not-found', 'This customer no longer exists.');
    if (leadRef && (!lead || lead.customerId !== customerRef.id)) throw new ValidationError('leadId', 'This lead belongs to another customer.');
    tx.set(db.collection('interactions').doc(), { ...entry, customerId: customerRef.id, leadId: data.leadId || null, conversationId: null, bookingId: null, by: actor.actorUid, createdAt: now() });
    if (entry.direction !== 'internal') tx.update(customerRef, { lastContactAt: now() });
    if (lead) {
      const reached = lead.stage === 'new' && entry.direction === 'out';
      tx.update(leadRef, { ...(reached ? { stage: 'contacted', stageChangedAt: now() } : {}), ...(nextFollowUp ? { nextFollowUp } : {}), updatedAt: now(), updatedBy: actor.actorUid });
    }
  });
  if (entry.direction === 'out' && data.leadId && data.leadId.startsWith('inquiry_')) await crm.closeTask(db, `reply_${data.leadId}`);
  return { saved: true };
}));

Object.assign(exports, { careMessage: care.careMessage, whatsappWebhook: care.whatsappWebhook });

// ---------------------------------------------------------------- Suppliers

exports.submitSupplierApplication = onCall(PUBLIC_CALL, guarded('submitSupplierApplication', async (request) => {
  const { website: trap, consent, companyWebsite, ...form } = request.data || {};
  if (trap) throw new ValidationError('form', 'The request could not be accepted.');
  if (consent !== true) throw new ValidationError('consent', 'Please agree so that we can review your application.');
  const input = clean({
    name: F.text('Business name', { required: true, max: 150 }),
    type: F.choice('Type of service', { required: true, of: SUPPLIER_TYPES }),
    contactName: F.text('Contact person', { required: true, max: 100 }),
    email: F.email('Email address', { required: true }),
    phone: F.phone('Phone number', { required: true }),
    country: F.text('Country', { required: true, max: 80 }),
    location: F.text('Location', { required: true, max: 200 }),
    services: F.text('Services', { required: true, max: 3000, multiline: true }),
    licenceNumber: F.text('Licence number', { max: 100 }),
    companyWebsite: F.url('Website'),
  }, { ...form, companyWebsite }, true);
  if (input.services.length < 20) throw new ValidationError('services', 'Tell us a little more about your services.');
  const allowed = await consume(db, [{ key: `supplier:ip:${clientIp(request.rawRequest)}`, max: 5 }, { key: `supplier:email:${input.email}`, max: 3 }]);
  if (!allowed) throw new HttpsError('resource-exhausted', 'Too many requests. Please try again in an hour or contact us directly.');

  const { companyWebsite: site, ...supplier } = input;
  const settings = await crm.automationSettings(db);
  // One open application per email; the answer is the same either way so nobody can probe for partners.
  const ref = db.collection('suppliers').doc(`apply_${hash(input.email).slice(0, 30)}`);
  const created = await ref.create({
    ...supplier, website: site, status: 'applied', source: 'website', capacity: null, languages: [], licenceExpiry: null, insuranceExpiry: null, rateNotes: '', notes: '',
    ownerUid: settings.suppliersUid, checks: {}, checkLog: {}, decisionNote: '', createdAt: now(), createdBy: null, updatedAt: now(), updatedBy: null,
  }).then(() => true, (error) => { if (error.code === 6) return false; throw error; });
  if (created) {
    await crm.addTask(db, `review_supplier_${ref.id}`, {
      title: `Review supplier application: ${input.name}`, area: 'suppliers', type: 'supplier_application', assigneeUid: settings.suppliersUid,
      dueDate: addDays(today(), 3), relatedType: 'suppliers', relatedId: ref.id,
    });
    const [applicant, team] = [
      await sendMail(mail.supplierReceived(input), { id: `supplier_${ref.id}`, kind: 'supplier_received', area: 'suppliers', relatedType: 'suppliers', relatedId: ref.id }),
      await sendMail(mail.supplierAlert(input), { id: `supplier_${ref.id}_team`, kind: 'team_alert', relatedType: 'suppliers', relatedId: ref.id }),
    ];
    await ref.update({ notifications: { applicant, admin: team } });
  }
  return { message: 'Application received.' };
}));

// ---------------------------------------------------------------- Starter content

/** Adds the written plan as drafts. Existing records are never changed, so it is safe to run twice. */
exports.importStarter = onCall(guarded('importStarter', async (request) => {
  const { kind, startDate } = request.data || {};
  const stamp = (actor) => ({ createdAt: now(), createdBy: actor.actorUid, updatedAt: now(), updatedBy: actor.actorUid });
  let actor;
  let records;
  if (kind === 'templates') {
    actor = requireStaff(request, 'sales');
    records = require('./data/message-templates').map(({ id, ...t }) => ['messageTemplates', id, { ...t, isActive: true, approved: false }]);
  } else if (kind === 'destinations') {
    actor = requireStaff(request, 'content');
    records = require('./data/destinations').map(({ id, ...d }) => ['destinations', id, { ...d, status: 'draft' }]);
  } else if (kind === 'faqs') {
    actor = requireStaff(request, 'content');
    records = require('./data/faqs').map(({ id, ...f }, order) => ['faqs', id, { ...f, order, status: 'draft' }]);
  } else if (kind === 'marketing') {
    actor = requireStaff(request, 'marketing');
    if (!isDate(startDate) || new Date(`${startDate}T00:00:00Z`).getUTCDay() !== 1) throw new ValidationError('startDate', 'Choose a Monday to start on.');
    if (startDate < today()) throw new ValidationError('startDate', 'Choose a Monday that has not passed.');
    records = require('./data/marketing-plan').build(startDate);
  } else throw new ValidationError('kind', 'Nothing to add.');

  const refs = records.map(([collection, id]) => db.collection(collection).doc(id));
  const existing = await db.getAll(...refs);
  const batch = db.batch();
  let added = 0;
  records.forEach(([, , data], i) => {
    if (existing[i].exists) return;
    batch.create(refs[i], { ...data, ...stamp(actor) });
    added++;
  });
  batch.set(db.collection('auditLogs').doc(), audit.entry({ ...actorFields(actor), action: `starter.${kind}`, target: kind, details: { added } }));
  await batch.commit();
  return { added, skipped: records.length - added };
}));

/** Website leads per campaign, as totals only: marketing staff do not see customer details. */
exports.campaignReport = onCall(guarded('campaignReport', async (request) => {
  requireStaff(request, 'marketing');
  const [report, channels] = [{}, {}];
  const count = (group, key, { stage, valueUsd }) => {
    const row = group[key] = group[key] || { leads: 0, won: 0, wonUsd: 0 };
    row.leads++;
    if (stage !== 'won') return;
    row.won++;
    row.wonUsd += valueUsd || 0;
  };
  for (const doc of (await db.collection('leads').get()).docs) {
    const lead = doc.data();
    if (lead.campaign) count(report, lead.campaign, lead);
    if (lead.channel) count(channels, lead.channel, lead);
  }
  return { report, channels };
}));

// ---------------------------------------------------------------- Automation

// Every hour: publishes scheduled website content, and once a day, at the hour chosen on the
// Automation page, runs the daily rules. A failed rule is tried again in the next two hours.
exports.dailyAutomation = onSchedule({ schedule: '0 * * * *', timeZone: 'Africa/Nairobi', timeoutSeconds: 300 }, async () => {
  const outcome = await runHourly(db, { publishDue, retries: { email_retries: retryEmails, whatsapp_retries: care.retryMessages } });
  logger.info('Hourly automation finished', outcome);
  const failed = [...(outcome.content === 'failed' ? ['scheduled_content'] : []), ...(outcome.failedRetries || []), ...(outcome.failedRules || [])];
  if (failed.length) throw new Error(`Rules failed: ${failed.join(', ')}`);
});

exports.runAutomation = onCall({ timeoutSeconds: 300 }, guarded('runAutomation', async (request) => {
  const actor = requireAdmin(request);
  const { tasksCreated, rules, failedRules, summary } = await runDaily(db, { trigger: 'manual', actorUid: actor.actorUid });
  return { tasksCreated, rules, failedRules, summary };
}));

exports.onInquiryCreate = onDocumentCreated('inquiries/{inquiryId}', async (event) => {
  if (event.data) await crm.intakeInquiry(db, event.params.inquiryId, event.data.data());
});

/** Builds customers and leads from requests received before the CRM existed. Repeatable; adds no tasks. */
exports.syncCrm = onCall({ timeoutSeconds: 540 }, guarded('syncCrm', async (request) => {
  const actor = requireAdmin(request);
  const count = { inquiries: 0, bookings: 0, skipped: 0 };
  for (const [name, intake] of [['inquiries', crm.intakeInquiry], ['bookings', crm.intakeBooking]]) {
    for (const doc of (await db.collection(name).get()).docs) count[(await intake(db, doc.id, doc.data(), { quiet: true })) ? name : 'skipped']++;
  }
  await db.collection('auditLogs').add(audit.entry({ ...actorFields(actor), action: 'crm.sync', target: 'customers', details: count }));
  return count;
}));

// ---------------------------------------------------------------- Search engines

const STATIC_PAGES = ['/', '/packages.html', '/destinations.html', '/gallery.html', '/reviews.html', '/about.html', '/contact.html', '/faq.html', '/partners.html', '/privacy.html', '/terms.html'];
exports.sitemap = onRequest(async (req, res) => {
  const [packages, destinations, pages] = await Promise.all([
    db.collection('packages').get(),
    db.collection('destinations').where('status', '==', 'published').get(),
    db.collection('pages').where('status', '==', 'published').get(),
  ]);
  const link = (path, slug) => `${path}?slug=${encodeURIComponent(slug)}`;
  const urls = [
    ...STATIC_PAGES,
    ...packages.docs.filter((d) => d.data().isActive !== false).map((d) => link('/package-detail.html', d.data().slug || d.id.replace(/^package-/, ''))),
    ...destinations.docs.map((d) => link('/destination.html', d.id)),
    ...pages.docs.filter((d) => !d.data().builtIn).map((d) => link('/page.html', d.id)),
  ];
  res.set('Cache-Control', 'public, max-age=3600').type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${mail.escapeHtml(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
});

const SHARED = {
  safari: { collection: 'packages', find: async (slug) => (await db.collection('packages').where('slug', '==', slug).limit(1).get()).docs[0] || db.collection('packages').doc(`package-${slug}`).get(), page: '/package-detail.html', read: (d) => [d.title, d.description, d.heroImage || (d.images || [])[0]] },
  destination: { collection: 'destinations', find: (slug) => db.collection('destinations').doc(slug).get(), page: '/destination.html', read: (d) => [`${d.name}, ${d.country}`, d.summary, d.heroImage] },
  page: { collection: 'pages', find: (slug) => db.collection('pages').doc(slug).get(), page: '/page.html', read: (d) => [d.title, d.heroText, d.heroImage] },
};
/**
 * Address used by the share buttons. Social networks do not run scripts, so they need the title,
 * text and photo in the page itself. People are sent straight on to the real page.
 */
exports.share = onRequest(async (req, res) => {
  const [kind, slug] = req.path.split('/').filter(Boolean).slice(-2);
  const shared = Object.prototype.hasOwnProperty.call(SHARED, kind) ? SHARED[kind] : null;
  const snap = shared && DOC_ID_RE.test(slug || '') ? await shared.find(slug) : null;
  const data = snap && snap.exists ? snap.data() : null;
  if (!data || !isLive(RECORDS[shared.collection], data)) return res.redirect(302, '/404.html');
  const [title, description, image] = shared.read(data);
  const target = `${shared.page}?slug=${encodeURIComponent(slug)}`;
  const e = mail.escapeHtml;
  const photo = data.socialImage || image || '/assets/images/hero-safari.jpg';
  const tags = {
    'og:type': 'website', 'og:site_name': 'Wild Safari Tours', 'og:title': data.socialTitle || data.seoTitle || title,
    'og:description': (data.socialDescription || data.seoDescription || description || '').slice(0, 200), 'og:image': photo.startsWith('/') ? SITE + photo : photo, 'og:url': `${SITE}/share/${kind}/${slug}`,
  };
  return res.set('Cache-Control', 'public, max-age=600').set('X-Robots-Tag', 'noindex').type('html').send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${e(tags['og:title'])}</title>
${Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${e(v)}">`).join('\n')}
<meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${SITE}${e(target)}">
<meta http-equiv="refresh" content="0; url=${e(target)}"></head>
<body><p><a href="${e(target)}">${e(tags['og:title'])}</a></p></body></html>`);
});
