/**
 * Records of money that staff already received or returned outside this system. Nothing here moves money.
 * Everything is refused until an administrator switches payment records on under Settings.
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { ValidationError, DOC_ID_RE, oneOf, text } = require('./lib/validation');
const { guarded, requireStaff } = require('./lib/access');
const { isDate } = require('./lib/fields');
const { today } = require('./lib/dates');
const { METHODS, CURRENCIES, balance, cents, keyOf, reconcile } = require('./lib/money');
const { notify } = require('./lib/notify');
const audit = require('./lib/audit');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const requireOn = async () => {
  if (((await db.doc('settings/finance').get()).data() || {}).records !== true) refuse('Payment records are switched off. An administrator can switch them on under Settings.');
};
const amountIn = (data, name, label) => {
  const value = data[name];
  if (typeof value !== 'number' || !(value > 0) || value > 100000000) throw new ValidationError(name, `${label} must be more than zero.`);
  if (Math.abs(cents(value) - value * 100) > 0.001) throw new ValidationError(name, `${label} can have two decimals at most.`);
  return cents(value) / 100;
};
const pastDate = (data, name, label) => {
  if (!isDate(data[name]) || data[name] > today()) throw new ValidationError(name, `${label} must be today or earlier.`);
  return data[name];
};
const docId = (data, name) => {
  if (typeof data[name] !== 'string' || !DOC_ID_RE.test(data[name])) throw new ValidationError(name, 'Record is required.');
  return data[name];
};
const log = (tx, actor, action, bookingId, details) => tx.set(db.collection('auditLogs').doc(), audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action, target: `bookings/${bookingId}`, details }));

/** Everything about one booking's money, read inside the transaction that changes it. */
const account = async (tx, bookingId) => {
  const [booking, payments, refunds] = await Promise.all([
    tx.get(db.collection('bookings').doc(bookingId)), tx.get(db.collection('payments').where('bookingId', '==', bookingId)), tx.get(db.collection('refunds').where('bookingId', '==', bookingId)),
  ]);
  if (!booking.exists) throw new HttpsError('not-found', 'This booking no longer exists.');
  return { booking: booking.data(), ...balance(payments.docs.map((d) => d.data()), refunds.docs.map((d) => d.data()), booking.data().totalPrice) };
};
/** One bank or M-Pesa reference stands for one movement of money. */
const refuseTwin = async (tx, method, reference) => {
  const key = `${method}:${keyOf(reference)}`;
  const twins = [...(await tx.get(db.collection('payments').where('key', '==', key))).docs, ...(await tx.get(db.collection('refunds').where('key', '==', key))).docs];
  if (twins.some((d) => d.data().status !== 'void')) refuse('This reference is already recorded.');
  return key;
};

exports.recordPayment = onCall(guarded('recordPayment', async (request) => {
  const actor = requireStaff(request, 'sales');
  await requireOn();
  const data = request.data || {};
  const bookingId = docId(data, 'bookingId');
  const method = oneOf(data, 'method', METHODS, 'Method');
  const currency = oneOf(data, 'currency', CURRENCIES, 'Currency');
  const amount = amountIn(data, 'amount', 'Amount received');
  // Trips are priced in dollars. For another currency a person states the value that was agreed.
  const amountUsd = currency === 'USD' ? amount : amountIn(data, 'amountUsd', 'Value in USD');
  const entry = {
    bookingId, method, currency, amount, amountUsd, reference: text(data, 'reference', { min: 3, max: 80, label: 'Reference' }),
    receivedOn: pastDate(data, 'receivedOn', 'Date received'), note: text(data, 'note', { max: 300, label: 'Note' }),
  };
  const ref = db.collection('payments').doc();
  await db.runTransaction(async (tx) => {
    const { booking } = await account(tx, bookingId);
    const key = await refuseTwin(tx, method, entry.reference);
    tx.set(ref, { ...entry, key, bookingReference: booking.reference || null, status: 'recorded', recordedBy: actor.actorUid, createdAt: now() });
    log(tx, actor, 'payment.record', bookingId, { reference: booking.reference || null, amountUsd, method });
  });
  return { id: ref.id };
}));

/** Corrects a wrong entry. The entry stays visible, with the reason. */
exports.voidPayment = onCall(guarded('voidPayment', async (request) => {
  const actor = requireStaff(request, 'manager');
  await requireOn();
  const data = request.data || {};
  const reason = text(data, 'reason', { min: 3, max: 300, label: 'Reason' });
  const ref = db.collection('payments').doc(docId(data, 'id'));
  await db.runTransaction(async (tx) => {
    const payment = (await tx.get(ref)).data();
    if (!payment) throw new HttpsError('not-found', 'This payment no longer exists.');
    if (payment.status !== 'recorded') refuse('This entry was already corrected.');
    const { refundable } = await account(tx, payment.bookingId);
    if (cents(refundable) < cents(payment.amountUsd)) refuse('Part of this money was refunded or promised back. Settle the refund first.');
    tx.update(ref, { status: 'void', voidReason: reason, voidedBy: actor.actorUid, voidedAt: now() });
    log(tx, actor, 'payment.void', payment.bookingId, { reference: payment.bookingReference, amountUsd: payment.amountUsd });
  });
  return { ok: true };
}));

/**
 * request (sales) -> approve or decline (manager, somebody else) -> paid (manager, after the money was sent).
 * An administrator may decide on their own request, because a small company can have only one.
 */
const STEPS = { approve: ['requested', 'approved'], decline: ['requested', 'declined'], paid: ['approved', 'paid'], withdraw: ['approved', 'declined'] };
exports.refundAction = onCall(guarded('refundAction', async (request) => {
  const data = request.data || {};
  const actor = requireStaff(request, data.action === 'request' ? 'sales' : 'manager');
  await requireOn();
  if (data.action === 'request') {
    const bookingId = docId(data, 'bookingId');
    const amountUsd = amountIn(data, 'amountUsd', 'Refund');
    const reason = text(data, 'reason', { min: 3, max: 500, label: 'Reason', multiline: true });
    const ref = db.collection('refunds').doc();
    const reference = await db.runTransaction(async (tx) => {
      const { booking, refundable } = await account(tx, bookingId);
      if (cents(amountUsd) > cents(refundable)) refuse(`At most $${refundable} can be refunded: what was received, less what was returned or promised.`);
      tx.set(ref, { bookingId, bookingReference: booking.reference || null, amountUsd, reason, status: 'requested', requestedBy: actor.actorUid, createdAt: now() });
      log(tx, actor, 'refund.request', bookingId, { reference: booking.reference || null, amountUsd });
      return booking.reference || bookingId;
    });
    await notify(db, `refund_${ref.id}`, { area: 'manager', except: actor.actorUid, title: `Decide about a refund: ${reference}`, link: '#payments' });
    return { id: ref.id };
  }
  const step = Object.prototype.hasOwnProperty.call(STEPS, data.action) ? STEPS[data.action] : null;
  if (!step) throw new ValidationError('action', 'This action is not known.');
  const ref = db.collection('refunds').doc(docId(data, 'id'));
  const details = data.action === 'paid'
    ? { method: oneOf(data, 'method', METHODS, 'Method'), currency: oneOf(data, 'currency', CURRENCIES, 'Currency'), amount: amountIn(data, 'amount', 'Amount sent'), reference: text(data, 'reference', { min: 3, max: 80, label: 'Reference' }), paidOn: pastDate(data, 'paidOn', 'Date sent'), paidBy: actor.actorUid }
    : { decisionNote: text(data, 'note', { min: data.action === 'approve' ? 0 : 3, max: 500, label: 'Reason' }), decidedBy: actor.actorUid, decidedAt: now() };
  const refund = await db.runTransaction(async (tx) => {
    const found = (await tx.get(ref)).data();
    if (!found) throw new HttpsError('not-found', 'This refund no longer exists.');
    if (found.status !== step[0]) refuse(`This refund is already ${found.status}.`);
    if (data.action === 'approve' && found.requestedBy === actor.actorUid && !actor.isAdmin) refuse('Someone else has to approve a refund you asked for.');
    if (details.currency === 'USD' && cents(details.amount) !== cents(found.amountUsd)) throw new ValidationError('amount', `The approved refund is $${found.amountUsd}.`);
    const key = data.action === 'paid' ? { key: await refuseTwin(tx, details.method, details.reference) } : {};
    tx.update(ref, { ...details, ...key, status: step[1], updatedAt: now() });
    log(tx, actor, `refund.${data.action}`, found.bookingId, { reference: found.bookingReference, amountUsd: found.amountUsd });
    return found;
  });
  await notify(db, `refund_${ref.id}_${data.action}`, { uid: refund.requestedBy, except: actor.actorUid, title: `Refund ${step[1]}: ${refund.bookingReference || 'booking'}`, link: `#bookings/${refund.bookingId}` });
  return { status: step[1] };
}));

/** Compares a statement with our records for one method and period. Saves only that it was done, and the counts. */
exports.reconcilePayments = onCall(guarded('reconcilePayments', async (request) => {
  const actor = requireStaff(request, 'manager');
  await requireOn();
  const data = request.data || {};
  const method = oneOf(data, 'method', METHODS, 'Method');
  const currency = oneOf(data, 'currency', CURRENCIES, 'Currency');
  if (!isDate(data.from) || !isDate(data.to) || data.to < data.from) throw new ValidationError('from', 'Choose a valid period.');
  if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2000) throw new ValidationError('rows', 'Add between 1 and 2000 lines.');
  const rows = data.rows.map((row, i) => {
    if (!row || typeof row.reference !== 'string' || !keyOf(row.reference) || row.reference.length > 80 || typeof row.amount !== 'number' || !Number.isFinite(row.amount) || !row.amount) throw new ValidationError('rows', `Line ${i + 1} needs a reference and an amount.`);
    return { reference: row.reference.trim(), amount: row.amount, currency };
  });
  const [payments, refunds] = await Promise.all(['payments', 'refunds'].map(async (name) => (await db.collection(name).where('method', '==', method).get()).docs.map((d) => ({ id: d.id, ...d.data() }))));
  const inPeriod = (day) => day >= data.from && day <= data.to;
  const pick = (sign) => (r) => ({ id: r.id, bookingId: r.bookingId, bookingReference: r.bookingReference, reference: r.reference, currency: r.currency, amount: sign * r.amount });
  const records = [
    ...payments.filter((p) => p.status === 'recorded' && p.currency === currency && inPeriod(p.receivedOn)).map(pick(1)),
    ...refunds.filter((r) => r.status === 'paid' && r.currency === currency && inPeriod(r.paidOn)).map(pick(-1)),
  ];
  const result = reconcile(records, rows);
  await db.collection('auditLogs').add(audit.entry({
    actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'payment.reconcile', target: 'payments',
    details: { method, currency, from: data.from, to: data.to, ...Object.fromEntries(Object.entries(result).map(([k, v]) => [k, v.length])) },
  }));
  return result;
}));
