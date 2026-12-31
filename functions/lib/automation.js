/**
 * Daily rules. Each one creates a task with an id built from its reason, so running
 * twice in a day, or every day while nothing changes, never creates duplicates.
 */
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');
const { today, addDays, hourNow } = require('./dates');
const { automationSettings, addTask } = require('./crm');
const mail = require('./email');
const { sendMail } = require('./health');

const ms = (value) => (value && typeof value.toMillis === 'function' ? value.toMillis() : 0);
const daysSince = (value, now) => (now - ms(value)) / 86400000;
const all = async (query) => (await query.get()).docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));

const RULES = {
  async lead_follow_up(db, s, { date }) {
    const leads = await all(db.collection('leads').where('nextFollowUp', '<=', date));
    return leads.filter((l) => l.nextFollowUp && !['won', 'lost'].includes(l.stage)).map((l) => [`follow_up_${l.id}_${l.nextFollowUp}`, {
      title: `Follow up: ${l.title}`, area: 'sales', type: 'lead_follow_up', assigneeUid: l.ownerUid || s.salesUid, relatedType: 'leads', relatedId: l.id,
    }]);
  },
  async quiet_lead(db, s, { date, now }) {
    const leads = await all(db.collection('leads').where('stage', 'in', ['contacted', 'qualified', 'proposal']));
    return leads.filter((l) => (!l.nextFollowUp || l.nextFollowUp < addDays(date, -s.quietLeadDays)) && daysSince(l.updatedAt, now) >= s.quietLeadDays).map((l) => [`quiet_${l.id}_${ms(l.updatedAt)}`, {
      title: `No activity on: ${l.title}`, details: 'Contact the customer, set a follow-up date, or close the lead.', area: 'sales', type: 'quiet_lead',
      assigneeUid: l.ownerUid || s.salesUid, relatedType: 'leads', relatedId: l.id,
    }]);
  },
  async quote_follow_up(db, s, { now }) {
    const bookings = await all(db.collection('bookings').where('status', '==', 'pending'));
    return bookings.filter((b) => b.type === 'quote' && b.totalPrice && !(b.quote && b.quote.status !== 'sent') && daysSince(b.updatedAt, now) >= s.quoteFollowUpDays).map((b) => [`quote_follow_up_${b.id}_${(b.quote && b.quote.version) || 0}`, {
      title: `Follow up quote ${b.reference || b.id}`, area: 'sales', type: 'quote_follow_up', assigneeUid: b.ownerUid || s.salesUid, relatedType: 'bookings', relatedId: b.id,
    }]);
  },
  async quote_expired(db, s, { date }) {
    const bookings = await all(db.collection('bookings').where('status', '==', 'pending'));
    return bookings.filter((b) => b.quote && b.quote.status === 'sent' && b.quote.validUntil < date).map((b) => [`quote_expired_${b.id}_${b.quote.version}`, {
      title: `Quote ended without an answer: ${b.reference || b.id}`, details: 'Send a new quote or close the request.', area: 'sales', type: 'quote_expired', assigneeUid: b.ownerUid || s.salesUid, relatedType: 'bookings', relatedId: b.id,
    }]);
  },
  async trips(db, s, { date }) {
    const bookings = await all(db.collection('bookings').where('status', '==', 'confirmed'));
    return bookings.filter((b) => b.startDate).flatMap((b) => {
      const base = { area: 'sales', assigneeUid: b.ownerUid || s.salesUid, relatedType: 'bookings', relatedId: b.id };
      const end = b.endDate || b.startDate;
      if (b.startDate > date && b.startDate <= addDays(date, s.preTripDays)) {
        return [[`pre_trip_${b.id}_${b.startDate}`, {
          ...base, title: `Prepare departure ${b.reference || b.id}`, type: 'pre_trip', priority: 'high', dueDate: date,
          details: `Leaves on ${b.startDate}.\nConfirm lodges, guide and transport.\nConfirm arrival details with the customer.\nCheck travel documents and insurance.${b.travellersAt ? '' : '\nAsk for the traveller details, which are still missing.'}\nFill in the trip information.\nSend the pre-travel message.`,
        }]];
      }
      if (end < date) return [[`trip_ended_${b.id}`, { ...base, title: `Trip ended: complete ${b.reference || b.id}`, type: 'trip_ended', details: 'Check that the trip went ahead, then mark the booking completed.' }]];
      return [];
    });
  },
  async waiting_conversation(db, s, { now }) {
    const open = await all(db.collection('conversations').where('status', '==', 'waiting_staff'));
    return open.filter((c) => daysSince(c.lastMessageAt, now) >= 1).map((c) => [`waiting_${c.id}_${ms(c.lastMessageAt)}`, {
      title: 'A customer is waiting for a reply', area: 'sales', type: 'waiting_conversation', priority: 'high',
      assigneeUid: c.assigneeUid || s.salesUid, relatedType: 'conversations', relatedId: c.id,
    }]);
  },
  async escalate_conversation(db, s, { now }) {
    const open = await all(db.collection('conversations').where('status', '==', 'waiting_staff'));
    return open.filter((c) => daysSince(c.lastMessageAt, now) >= s.escalateDays).map((c) => [`escalate_${c.id}_${ms(c.lastMessageAt)}`, {
      title: `No reply for ${s.escalateDays} days: a customer is still waiting`, area: 'sales', type: 'escalate_conversation', priority: 'high', assigneeUid: s.managerUid || c.assigneeUid || s.salesUid, relatedType: 'conversations', relatedId: c.id,
    }]);
  },
  async conversation_follow_up(db, s, { date }) {
    const due = await all(db.collection('conversations').where('followUpDate', '<=', date));
    return due.filter((c) => c.followUpDate && c.status !== 'resolved').map((c) => [`care_${c.id}_${c.followUpDate}`, {
      title: 'Customer care follow-up', area: 'sales', type: 'conversation_follow_up', assigneeUid: c.assigneeUid || s.salesUid, relatedType: 'conversations', relatedId: c.id,
    }]);
  },
  async supplier_documents(db, s, { date }) {
    const suppliers = await all(db.collection('suppliers').where('status', 'in', ['verified', 'active']));
    const limit = addDays(date, s.expiryWarningDays);
    return suppliers.flatMap((p) => [['licenceExpiry', 'licence'], ['insuranceExpiry', 'insurance']]
      .filter(([field]) => p[field] && p[field] <= limit)
      .map(([field, label]) => [`${label}_${p.id}_${p[field]}${p[field] < date ? '_expired' : ''}`, {
        title: `${p.name}: ${label} ${p[field] < date ? 'has expired' : 'expires soon'}`, details: `Expiry date ${p[field]}. Ask for the renewed document.`,
        area: 'suppliers', type: 'supplier_documents', priority: 'high', assigneeUid: p.ownerUid || s.suppliersUid, relatedType: 'suppliers', relatedId: p.id,
      }]));
  },
  async supplier_information(db, s, { now }) {
    const asked = await all(db.collection('suppliers').where('informationRequest.status', '==', 'open'));
    return asked.filter((p) => daysSince(p.informationRequest.askedAt, now) >= 7).map((p) => [`supplier_information_${p.id}_${ms(p.informationRequest.askedAt)}`, {
      title: `${p.name} has not sent the information`, area: 'suppliers', type: 'supplier_information', assigneeUid: p.ownerUid || s.suppliersUid, relatedType: 'suppliers', relatedId: p.id,
    }]);
  },
  /** Off until a period is chosen. A person decides each case: nothing is erased by the schedule. */
  async data_retention(db, s, { date }) {
    if (!s.retentionMonths) return [];
    const limit = Date.parse(date) - s.retentionMonths * 30.4 * 86400000;
    const [customers, bookings] = [await all(db.collection('customers')), await all(db.collection('bookings'))];
    const booked = new Set(bookings.map((b) => b.customerId).filter(Boolean));
    const old = customers.filter((c) => !booked.has(c.id) && Math.max(ms(c.lastContactAt), ms(c.updatedAt), ms(c.createdAt)) < limit);
    return old.length ? [[`retention_${date.slice(0, 7)}`, {
      title: `Review ${old.length} inactive customer profile${old.length === 1 ? '' : 's'}`, details: `No contact for ${s.retentionMonths} months and no booking. On the Customers page choose "Inactive", then ask an administrator to erase the ones you no longer need.`, area: 'general', type: 'data_retention', assigneeUid: s.managerUid,
    }]] : [];
  },
  async content(db, s, { date }) {
    const items = await all(db.collection('contentItems').where('scheduledDate', '<=', addDays(date, s.contentLeadDays)));
    return items.flatMap((c) => {
      const base = { area: 'marketing', assigneeUid: c.ownerUid || s.marketingUid, relatedType: 'contentItems', relatedId: c.id, dueDate: c.scheduledDate };
      if (c.status === 'approved' && c.scheduledDate <= date) return [[`publish_${c.id}_${c.scheduledDate}`, { ...base, title: `Publish today: ${c.title}`, type: 'publish_content', priority: 'high', dueDate: date }]];
      if (['draft', 'in_review', 'changes_requested'].includes(c.status)) return [[`content_${c.id}_${c.scheduledDate}`, { ...base, title: `Not approved yet: ${c.title}`, type: 'content_approval' }]];
      return [];
    });
  },
};

/** Asks for a review once, a few days after a completed trip. Off until an administrator turns it on. */
const requestReviews = async (db, settings, { date }) => {
  const result = { sent: 0, queued: 0, failed: 0, blocked: 0, not_configured: 0 };
  if (!settings.reviewRequestEmail) return result;
  const bookings = await all(db.collection('bookings').where('status', '==', 'completed'));
  for (const b of bookings.filter((x) => x.endDate && x.endDate <= addDays(date, -2) && x.endDate >= addDays(date, -30) && x.customer && x.customer.email)) {
    if (['sent', 'blocked'].includes(b.reviewRequest)) continue;
    const outcome = await sendMail(mail.reviewRequest(b), { id: `review_${b.id}`, kind: 'review_request', area: 'sales', relatedType: 'bookings', relatedId: b.id });
    result[outcome]++;
    if (['sent', 'blocked'].includes(outcome)) await b.ref.update({ reviewRequest: outcome });
  }
  return result;
};

/** The daily run tries these again itself, so the hourly retry leaves them alone. */
const deliver = async (result, uid, message, kind, date) => {
  const outcome = await sendMail(message, { id: `${kind}_${date}_${uid}`, kind, retry: false });
  result[outcome]++;
  if (outcome === 'sent') result.reached.push(uid);
};
/** `reached`: who already had this email today, so a second attempt never writes to them again. */
const sendDigests = async (db, { date, reached = [] }) => {
  const result = { sent: 0, queued: 0, failed: 0, blocked: 0, not_configured: 0, reached: [...reached] };
  const due = (await all(db.collection('tasks').where('status', 'in', ['open', 'in_progress']))).filter((t) => t.assigneeUid && t.dueDate && t.dueDate <= date);
  const byPerson = Map.groupBy(due, (t) => t.assigneeUid);
  for (const [uid, tasks] of byPerson) {
    const person = (await db.collection('staff').doc(uid).get()).data();
    if (person && person.active && person.email && !reached.includes(uid)) await deliver(result, uid, mail.taskDigest(person, tasks, date), 'digest', date);
  }
  return result;
};

/** Numbers for the start of the day. Totals only, so it can be emailed. */
const summarise = async (db, s, { date, now }) => {
  const day = Timestamp.fromMillis(now - 86400000);
  const count = async (query) => (await query.count().get()).data().count;
  const col = (name) => db.collection(name);
  const [pending, confirmed, suppliers, content, tasks] = await Promise.all([
    all(col('bookings').where('status', '==', 'pending')), all(col('bookings').where('status', '==', 'confirmed')), all(col('suppliers').where('status', 'in', ['verified', 'active'])),
    all(col('contentItems').where('scheduledDate', '>=', date).where('scheduledDate', '<=', addDays(date, 7))), all(col('tasks').where('status', 'in', ['open', 'in_progress'])),
  ]);
  return {
    newInquiries: await count(col('inquiries').where('createdAt', '>=', day)), newBookings: await count(col('bookings').where('createdAt', '>=', day)),
    pendingBookings: pending.length, acceptedQuotes: pending.filter((b) => b.quote && b.quote.status === 'accepted').length,
    openRequests: [...pending, ...confirmed].filter((b) => b.changeRequest && b.changeRequest.status === 'open').length,
    departures: confirmed.filter((b) => b.startDate >= date && b.startDate <= addDays(date, 7)).length,
    waitingConversations: await count(col('conversations').where('status', '==', 'waiting_staff')), lateTasks: tasks.filter((t) => t.dueDate && t.dueDate < date).length,
    supplierApplications: await count(col('suppliers').where('status', '==', 'applied')),
    expiringDocuments: suppliers.filter((p) => [p.licenceExpiry, p.insuranceExpiry].some((d) => d && d <= addDays(date, s.expiryWarningDays))).length,
    contentDue: content.filter((c) => ['draft', 'in_review', 'changes_requested'].includes(c.status)).length, websiteReview: await count(col('contentDrafts').where('state', '==', 'in_review')),
  };
};
const sendSummary = async (db, summary, { date, reached = [] }) => {
  const result = { sent: 0, queued: 0, failed: 0, blocked: 0, not_configured: 0, reached: [...reached] };
  const people = (await all(db.collection('staff').where('active', '==', true))).filter((p) => p.email && (p.admin || (p.roles || []).includes('manager')));
  for (const person of people) if (!reached.includes(person.id)) await deliver(result, person.id, mail.dailySummary(person, summary, date), 'summary', date);
  return result;
};
/** Read notices are not business records. */
const tidyNotifications = async (db, now) => {
  const old = await db.collection('notifications').where('createdAt', '<', Timestamp.fromMillis(now - 60 * 86400000)).limit(500).get();
  const writer = db.bulkWriter();
  old.docs.forEach((d) => writer.delete(d.ref));
  await writer.close();
};

/** `only`: the rules that failed earlier today. `save`: where a scheduled run keeps its result. */
const runDaily = async (db, { trigger, actorUid = null, now = Date.now(), only = null, before = {}, save = null }) => {
  const settings = await automationSettings(db);
  const date = today(now);
  if (!settings.enabled && trigger === 'schedule') return { skipped: true };
  const outcome = { trigger, actorUid, date, tasksCreated: 0, rules: {}, failedRules: [], pausedRules: settings.pausedRules || [] };
  // A paused, already finished or failing step never stops the others, and never looks like success.
  const step = async (name, work) => {
    if (only && !only.includes(name)) return;
    if (outcome.pausedRules.includes(name)) return;
    try {
      await work();
    } catch (error) {
      logger.error(`Automation rule ${name} failed`, error);
      outcome.failedRules.push(name);
    }
  };
  // Emails that were refused count as a failure, so they are tried again and shown on the Automation page.
  const emails = async (key, work) => {
    outcome[key] = await work((before[key] && before[key].reached) || []);
    if (outcome[key].failed) throw new Error(`${outcome[key].failed} emails were not accepted`);
  };
  for (const [name, rule] of Object.entries(RULES)) {
    await step(name, async () => {
      let created = 0;
      for (const [id, task] of await rule(db, settings, { date, now })) if (await addTask(db, id, { dueDate: date, ...task, assigneeUid: task.assigneeUid || null })) created++;
      outcome.rules[name] = created;
      outcome.tasksCreated += created;
    });
  }
  await step('review_emails', () => emails('reviewEmails', () => requestReviews(db, settings, { date })));
  if (trigger === 'schedule') await step('task_digest', () => emails('digestEmails', (reached) => sendDigests(db, { date, reached })));
  await step('daily_summary', async () => {
    outcome.summary = await summarise(db, settings, { date, now });
    if (trigger === 'schedule' && settings.dailySummaryEmail) await emails('summaryEmails', (reached) => sendSummary(db, outcome.summary, { date, reached }));
  });
  await tidyNotifications(db, now).catch((error) => logger.error('Old notifications were not removed', error));
  if (save) await save(outcome);
  else await db.collection('automationRuns').add({ ...outcome, createdAt: FieldValue.serverTimestamp() });
  return outcome;
};

const MAX_ATTEMPTS = 3;
/** One record per day claims the run, so two schedulers or a repeated call cannot both do the work. */
const claimToday = (db, date, now) => {
  const ref = db.collection('automationRuns').doc(`daily_${date}`);
  return db.runTransaction(async (tx) => {
    const run = (await tx.get(ref)).data();
    const stuck = run && run.state === 'running' && now - ms(run.startedAt) > 30 * 60000;
    if (run && !stuck && (run.state !== 'failed' || run.attempts >= MAX_ATTEMPTS)) return null;
    const attempts = ((run && run.attempts) || 0) + 1;
    if (attempts > MAX_ATTEMPTS) return null;
    tx.set(ref, { state: 'running', attempts, startedAt: Timestamp.fromMillis(now), createdAt: (run && run.createdAt) || Timestamp.fromMillis(now) }, { merge: true });
    return { ref, before: run || {}, only: run && run.state === 'failed' ? run.failedRules : null };
  });
};
const runHourly = async (db, { publishDue, retries = {}, now = Date.now() }) => {
  const settings = await automationSettings(db);
  // Messages people already sent. They go out even when the daily rules are off.
  const failedRetries = [];
  for (const [name, retry] of Object.entries(retries)) {
    await retry(db, now).catch((error) => { logger.error(`${name} could not run`, error); failedRetries.push(name); });
  }
  // Scheduled website content was approved by a person, so it is published even if the daily rules are off.
  const content = (settings.pausedRules || []).includes('scheduled_content') ? 'paused' : await publishDue(now).catch((error) => {
    logger.error('Scheduled publishing could not run', error);
    return 'failed';
  });
  if (!settings.enabled) return { content, failedRetries, skipped: 'off' };
  if (hourNow(now) < settings.runHour) return { content, failedRetries, skipped: 'too_early' };
  const claim = await claimToday(db, today(now), now);
  if (!claim) return { content, failedRetries, skipped: 'done' };
  const outcome = await runDaily(db, { trigger: 'schedule', now, only: claim.only, before: claim.before, save: (o) => claim.ref.set({
    ...o, rules: { ...(claim.before.rules || {}), ...o.rules }, tasksCreated: (claim.before.tasksCreated || 0) + o.tasksCreated, state: o.failedRules.length ? 'failed' : 'done',
  }, { merge: true }) });
  return { content, failedRetries, ...outcome };
};

module.exports = { RULES, runDaily, runHourly, sendDigests, summarise };
