/** Work on the customer base as a whole: merging duplicates, exports and erasure. */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { ValidationError, DOC_ID_RE, text } = require('./lib/validation');
const { phoneDigits } = require('./lib/fields');
const { guarded, requireStaff, requireAdmin } = require('./lib/access');
const { hash } = require('./lib/booking');
const links = require('./lib/links');
const audit = require('./lib/audit');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const idIn = (data, field) => {
  if (!data || typeof data[field] !== 'string' || !DOC_ID_RE.test(data[field])) throw new ValidationError(field, 'Customer is required.');
  return data[field];
};
const linkedTo = async (collection, id) => (await db.collection(collection).where('customerId', '==', id).get()).docs;
const unique = (values, except) => [...new Set(values.filter((v) => v && v !== except))];

/**
 * Keeps one profile and moves everything from the other to it. The profile that goes is stored
 * in customerMerges with the list of moved records, so an administrator can undo a mistake.
 */
exports.mergeCustomers = onCall(guarded('mergeCustomers', async (request) => {
  const actor = requireStaff(request, 'manager');
  const [keepId, removeId] = [idIn(request.data, 'keepId'), idIn(request.data, 'removeId')];
  if (keepId === removeId) throw new ValidationError('removeId', 'Choose two different customers.');
  const [keepRef, removeRef] = [db.collection('customers').doc(keepId), db.collection('customers').doc(removeId)];
  const moved = { leads: [], interactions: [], conversations: [], bookings: [] };
  const writer = db.bulkWriter();
  const move = async () => {
    for (const name of Object.keys(moved)) {
      for (const doc of await linkedTo(name, removeId)) {
        moved[name].push(doc.id);
        writer.update(doc.ref, { customerId: keepId });
      }
    }
  };

  const merged = await db.runTransaction(async (tx) => {
    const [keepSnap, removeSnap] = await tx.getAll(keepRef, removeRef);
    const [keep, remove] = [keepSnap.data(), removeSnap.data()];
    if (!keep || !remove) throw new HttpsError('not-found', 'One of these customers no longer exists.');
    const next = {
      email: keep.email || remove.email || '', phone: keep.phone || remove.phone || '', country: keep.country || remove.country || '',
      ownerUid: keep.ownerUid || remove.ownerUid || null,
      tags: unique([...(keep.tags || []), ...(remove.tags || [])]).slice(0, 15),
      notes: [keep.notes, remove.notes].filter(Boolean).join('\n\n').slice(0, 5000),
      // Consent given for one address does not cover the other.
      marketingConsent: Boolean(keep.marketingConsent),
    };
    next.phoneDigits = phoneDigits(next.phone);
    next.otherEmails = unique([...(keep.otherEmails || []), ...(remove.otherEmails || []), remove.email], next.email);
    next.otherPhones = unique([...(keep.otherPhones || []), ...(remove.otherPhones || []), phoneDigits(remove.phone)], next.phoneDigits);
    tx.update(keepRef, { ...next, updatedAt: now(), updatedBy: actor.actorUid });
    tx.set(db.collection('customerMerges').doc(removeId), { keepId, removed: remove, before: keep, mergedBy: actor.actorUid, createdAt: now() });
    tx.delete(removeRef);
    tx.set(db.collection('auditLogs').doc(), audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'customers.merge', target: `customers/${keepId}`, details: { removed: removeId } }));
    return keep.name;
  });
  await move();
  for (const id of [...moved.leads, ...moved.conversations]) writer.update(db.collection(moved.leads.includes(id) ? 'leads' : 'conversations').doc(id), { customerName: merged });
  await writer.close();
  await db.collection('customerMerges').doc(removeId).update({ moved });
  return { id: keepId, moved: Object.fromEntries(Object.entries(moved).map(([k, v]) => [k, v.length])) };
}));

// ---------------------------------------------------------------- Exports

const iso = (value) => (value && value.toMillis ? new Date(value.toMillis()).toISOString() : '');
const EXPORTS = {
  customers: { area: 'manager', row: (c) => [c.name, c.email, c.phone, c.country, c.source, c.marketingConsent ? 'Yes' : 'No', (c.tags || []).join('; ')] },
  leads: { area: 'sales', row: (l) => [l.title, l.customerName, l.stage, l.source, l.valueUsd, l.travelDate, l.guests, l.nextFollowUp, l.campaign, iso(l.createdAt)] },
  bookings: { area: 'sales', row: (b) => { const c = b.customer || b; return [b.reference, b.type || 'booking', b.status, c.name, c.email, c.phone, b.packageTitle, b.guests, typeof b.travelDates === 'string' ? b.travelDates : '', b.totalPrice, b.specialRequests, iso(b.createdAt)]; } },
  newsletterSubscribers: { area: 'marketing_lead', row: (s) => [s.email, iso(s.createdAt)] },
};
/** Personal data leaves the system only here: with a reason, a permission and an entry in the activity log. */
exports.exportRecords = onCall(guarded('exportRecords', async (request) => {
  const { kind, ids } = request.data || {};
  const definition = Object.prototype.hasOwnProperty.call(EXPORTS, kind) ? EXPORTS[kind] : null;
  if (!definition) throw new ValidationError('kind', 'This list cannot be exported.');
  const actor = requireStaff(request, definition.area);
  const reason = text(request.data, 'reason', { min: 5, max: 300, label: 'Reason' });
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > 5000 || ids.some((id) => typeof id !== 'string'))) throw new ValidationError('ids', 'The selection is not valid.');
  const wanted = ids && new Set(ids);
  const docs = (await db.collection(kind).get()).docs.filter((d) => !wanted || wanted.has(d.id));
  await db.collection('auditLogs').add(audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'data.export', target: kind, details: { rows: docs.length, reason } }));
  return { rows: docs.map((d) => definition.row(d.data()).map((v) => (v === undefined || v === null ? '' : v))) };
}));

// ---------------------------------------------------------------- Erasure

const ERASED = 'Erased customer';
/**
 * Removes a person on request. Finished bookings stay for the accounts, without anything that
 * identifies them. Their website account, if they have one, is deleted by them or in the console.
 */
exports.eraseCustomer = onCall({ timeoutSeconds: 300 }, guarded('eraseCustomer', async (request) => {
  const actor = requireAdmin(request);
  const id = idIn(request.data, 'customerId');
  const ref = db.collection('customers').doc(id);
  const customer = (await ref.get()).data();
  if (!customer) throw new HttpsError('not-found', 'This customer no longer exists.');
  if (String(request.data.confirmName || '').trim() !== customer.name) throw new ValidationError('confirmName', 'Type the customer\'s name exactly as shown.');

  const emails = unique([customer.email, ...(customer.otherEmails || [])]);
  const bookings = new Map((await linkedTo('bookings', id)).map((d) => [d.id, d]));
  for (const email of emails) (await db.collection('bookings').where('customer.email', '==', email).get()).docs.forEach((d) => bookings.set(d.id, d));
  const open = [...bookings.values()].filter((d) => ['pending', 'confirmed'].includes(d.data().status || 'pending'));
  if (open.length) refuse(`Finish or cancel ${open.map((d) => d.data().reference || d.id).join(', ')} first.`);

  const count = { bookings: bookings.size, inquiries: 0, records: 0 };
  const writer = db.bulkWriter();
  const uids = new Set();
  const drop = (doc) => { writer.delete(doc.ref); count.records++; };
  for (const doc of bookings.values()) {
    const b = doc.data();
    if (b.userId) uids.add(b.userId);
    writer.update(doc.ref, {
      customer: { name: ERASED, email: '', phone: '' }, userId: null, customerId: null, specialRequests: '', erasedAt: now(),
      ...(b.name ? { name: ERASED } : {}), ...(b.email ? { email: '' } : {}), ...(b.phone ? { phone: '' } : {}),
      ...(b.changeRequest ? { changeRequest: { ...b.changeRequest, message: '', answer: '' } } : {}), ...(b.quote ? { quote: { ...b.quote, message: '' } } : {}),
      history: (b.history || []).map((entry) => ({ ...entry, note: '' })), tripInfo: null,
    });
    for (const name of ['bookingNotes', 'bookingTravellers']) writer.delete(db.collection(name).doc(doc.id));
    writer.delete(links.keyRef(db, 'booking', doc.id));
  }
  for (const email of emails) {
    for (const doc of (await db.collection('inquiries').where('email', '==', email).get()).docs) { writer.delete(doc.ref); count.inquiries++; }
    writer.delete(db.collection('newsletterSubscribers').doc(hash(email)));
  }
  for (const uid of uids) for (const doc of (await db.collection('reviews').where('userId', '==', uid).get()).docs) writer.update(doc.ref, { name: 'Traveller' });
  for (const name of ['interactions', 'leads', 'conversations']) {
    for (const doc of await linkedTo(name, id)) {
      for (const task of (await db.collection('tasks').where('relatedId', '==', doc.id).get()).docs) drop(task);
      if (name === 'conversations') await db.recursiveDelete(doc.ref);
      else drop(doc);
    }
  }
  for (const doc of (await db.collection('tasks').where('relatedId', '==', id).get()).docs) drop(doc);
  for (const doc of (await db.collection('customerMerges').where('keepId', '==', id).get()).docs) drop(doc);
  writer.delete(ref);
  await writer.close();
  // The log says that it happened, not to whom.
  await db.collection('auditLogs').add(audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'customers.erase', target: 'customers', details: count }));
  return { ...count, hasAccount: uids.size > 0 };
}));
