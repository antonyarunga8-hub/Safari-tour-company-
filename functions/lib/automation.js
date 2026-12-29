/**
 * Daily rules. Each one creates a task with an id built from its reason, so running
 * twice in a day, or every day while nothing changes, never creates duplicates.
 */
const { FieldValue } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');
const { today, addDays } = require('./dates');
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
  async quiet_lead(db, s, { now }) {
    const leads = await all(db.collection('leads').where('stage', 'in', ['contacted', 'qualified', 'proposal']));
    return leads.filter((l) => !l.nextFollowUp && daysSince(l.updatedAt, now) >= s.quietLeadDays).map((l) => [`quiet_${l.id}_${ms(l.updatedAt)}`, {
      title: `No activity on: ${l.title}`, details: 'Contact the customer, set a follow-up date, or close the lead.', area: 'sales', type: 'quiet_lead',
      assigneeUid: l.ownerUid || s.salesUid, relatedType: 'leads', relatedId: l.id,
    }]);
  },
  async quote_follow_up(db, s, { now }) {
    const bookings = await all(db.collection('bookings').where('status', '==', 'pending'));
    return bookings.filter((b) => b.type === 'quote' && b.totalPrice && daysSince(b.updatedAt, now) >= s.quoteFollowUpDays).map((b) => [`quote_follow_up_${b.id}`, {
      title: `Follow up quote ${b.reference || b.id}`, area: 'sales', type: 'quote_follow_up', assigneeUid: s.salesUid, relatedType: 'bookings', relatedId: b.id,
    }]);
  },
  async trips(db, s, { date }) {
    const bookings = await all(db.collection('bookings').where('status', '==', 'confirmed'));
    return bookings.filter((b) => b.startDate).flatMap((b) => {
      const base = { area: 'sales', assigneeUid: s.salesUid, relatedType: 'bookings', relatedId: b.id };
      const end = b.endDate || b.startDate;
      if (b.startDate > date && b.startDate <= addDays(date, s.preTripDays)) {
        return [[`pre_trip_${b.id}`, {
          ...base, title: `Prepare departure ${b.reference || b.id}`, type: 'pre_trip', priority: 'high', dueDate: date,
          details: `Leaves on ${b.startDate}.\nConfirm lodges, guide and transport.\nConfirm arrival details with the customer.\nCheck travel documents and insurance.\nSend the pre-travel message.`,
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
      .map(([field, label]) => [`${label}_${p.id}_${p[field]}`, {
        title: `${p.name}: ${label} ${p[field] < date ? 'has expired' : 'expires soon'}`, details: `Expiry date ${p[field]}. Ask for the renewed document.`,
        area: 'suppliers', type: 'supplier_documents', priority: 'high', assigneeUid: p.ownerUid || s.suppliersUid, relatedType: 'suppliers', relatedId: p.id,
      }]));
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
  const result = { sent: 0, failed: 0, not_configured: 0 };
  if (!settings.reviewRequestEmail) return result;
  const bookings = await all(db.collection('bookings').where('status', '==', 'completed'));
  for (const b of bookings.filter((x) => x.endDate && x.endDate <= addDays(date, -2) && x.endDate >= addDays(date, -30) && x.customer && x.customer.email)) {
    if (b.reviewRequest === 'sent') continue;
    const outcome = await sendMail(mail.reviewRequest(b));
    result[outcome]++;
    if (outcome === 'sent') await b.ref.update({ reviewRequest: 'sent' });
  }
  return result;
};

const sendDigests = async (db, { date }) => {
  const result = { sent: 0, failed: 0, not_configured: 0 };
  const due = (await all(db.collection('tasks').where('status', 'in', ['open', 'in_progress']))).filter((t) => t.assigneeUid && t.dueDate && t.dueDate <= date);
  const byPerson = Map.groupBy(due, (t) => t.assigneeUid);
  for (const [uid, tasks] of byPerson) {
    const person = (await db.collection('staff').doc(uid).get()).data();
    if (person && person.active && person.email) result[await sendMail(mail.taskDigest(person, tasks, date))]++;
  }
  return result;
};

const runDaily = async (db, { trigger, actorUid = null, now = Date.now() }) => {
  const settings = await automationSettings(db);
  const date = today(now);
  if (!settings.enabled && trigger === 'schedule') return { skipped: true };
  const outcome = { trigger, actorUid, date, tasksCreated: 0, rules: {}, failedRules: [] };
  for (const [name, rule] of Object.entries(RULES)) {
    try {
      let created = 0;
      for (const [id, task] of await rule(db, settings, { date, now })) if (await addTask(db, id, { dueDate: date, ...task, assigneeUid: task.assigneeUid || null })) created++;
      outcome.rules[name] = created;
      outcome.tasksCreated += created;
    } catch (error) {
      // One broken rule must not stop the others, and must not look like success.
      logger.error(`Automation rule ${name} failed`, error);
      outcome.failedRules.push(name);
    }
  }
  outcome.reviewEmails = await requestReviews(db, settings, { date });
  outcome.digestEmails = trigger === 'schedule' ? await sendDigests(db, { date }) : null;
  await db.collection('automationRuns').add({ ...outcome, createdAt: FieldValue.serverTimestamp() });
  return outcome;
};

module.exports = { RULES, runDaily, sendDigests };
