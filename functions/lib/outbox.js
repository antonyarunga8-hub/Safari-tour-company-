/**
 * Every email the system sends. Each one has a record that says what is really known about it:
 * SendGrid accepting an email is not delivery, and only its signed report can say "delivered".
 *
 * emails/{id}         who, what kind, state. Staff read it, never the text.
 * emailContents/{id}  the text, kept only while the email may have to be sent again. No client access.
 * emailBlocks/{hash}  addresses that refused our email for good, so we stop writing to them.
 */
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const mail = require('./email');
const { hash } = require('./booking');

const now = () => FieldValue.serverTimestamp();
const at = (ms) => Timestamp.fromMillis(ms);
/** Waiting time before each new attempt. After the last one the email counts as failed. */
const WAIT_MINUTES = [5, 60, 240, 720];
const STUCK_MS = 15 * 60000;
/** A later report never moves an email back: reports arrive late, twice and out of order. */
const RANK = { sending: 0, retry: 0, failed: 0, accepted: 1, deferred: 2, refused: 3, delivered: 4, bounced: 5, dropped: 5, complained: 6 };
const PROBLEMS = ['refused', 'bounced', 'dropped', 'complained', 'failed'];
/** The address does not take our email. Trying again would change nothing. */
const FINAL = ['refused', 'bounced', 'dropped', 'complained'];
const KINDS = {
  booking_received: 'the confirmation that we received a request', booking_status: 'the news about a booking', quote: 'a quote', booking_changed: 'a change to a trip',
  request_declined: 'our answer to a request', inquiry_received: 'the confirmation of a message', review_request: 'a request for a review',
  supplier_received: 'the confirmation of a partner application', supplier_request: 'a request for documents',
};
const refs = (db, id) => ({ record: db.collection('emails').doc(id), content: db.collection('emailContents').doc(id) });
const blockRef = (db, address) => db.collection('emailBlocks').doc(hash(String(address).trim().toLowerCase()));

/** Tells the team that has to act. Emails to staff do not need a task: the same news is in the portal. */
const reportProblem = async (db, id, email) => {
  if (!KINDS[email.kind] || !['sales', 'suppliers'].includes(email.area)) return;
  const { addTask } = require('./crm');
  await addTask(db, `email_problem_${id}`, {
    title: `An email did not arrive: ${KINDS[email.kind]}`, details: 'Check the address, and contact them another way.', type: 'email_problem', priority: 'high',
    area: email.area, relatedType: email.relatedType, relatedId: email.relatedId,
  });
};

/** Sends an email that is already claimed as "sending", and keeps what came of it. */
const transmit = async (db, id, message, { attempts, retry }) => {
  const { record, content } = refs(db, id);
  const answer = await mail.attempt({ ...message, customArgs: { mailId: id } });
  if (answer.result === 'sent') {
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(record)).data();
      // The delivery report can overtake this line.
      if (current) tx.update(record, { ...(RANK[current.state] < RANK.accepted ? { state: 'accepted' } : {}), providerId: answer.messageId, nextAttemptAt: null, reason: '', updatedAt: now() });
      tx.delete(content);
    });
    return 'sent';
  }
  const again = retry && answer.temporary && attempts <= WAIT_MINUTES.length;
  await record.update({
    state: again ? 'retry' : 'failed', reason: `The email service answered ${answer.code}.`, updatedAt: now(),
    nextAttemptAt: again ? at(Date.now() + WAIT_MINUTES[attempts - 1] * 60000) : null,
  });
  if (!again && retry) await reportProblem(db, id, (await record.get()).data());
  return again ? 'queued' : 'failed';
};

/**
 * `id` names the reason for the email. The same id is never accepted twice, so a repeated event
 * cannot write to a customer twice. `retry: false`: the caller tries again itself.
 * Returns 'sent' (accepted by SendGrid), 'queued', 'failed', 'blocked' (this address does not take our email) or 'not_configured'.
 */
const sendEmail = async (db, message, { id = null, kind, area = 'staff', relatedType = null, relatedId = null, retry = true }) => {
  if (!mail.configured()) return 'not_configured';
  const key = id || db.collection('emails').doc().id;
  const { record, content } = refs(db, key);
  const claim = await db.runTransaction(async (tx) => {
    const [current, block] = await tx.getAll(record, blockRef(db, message.to));
    const known = current.data();
    if (known && known.state !== 'failed') return { result: { retry: 'queued', sending: 'queued', deferred: 'sent', accepted: 'sent', delivered: 'sent' }[known.state] || (FINAL.includes(known.state) ? 'blocked' : 'failed') };
    const attempts = 1;
    const base = { to: message.to, subject: message.subject, kind, area, relatedType, relatedId, retry, attempts, providerId: null, nextAttemptAt: null, createdAt: (known && known.createdAt) || now(), updatedAt: now() };
    if (block.exists) {
      tx.set(record, { ...base, state: 'dropped', attempts: 0, reason: 'This address refused an earlier email from us.' });
      return { result: 'blocked', blocked: base };
    }
    tx.set(record, { ...base, state: 'sending', reason: '', claimedAt: at(Date.now()) });
    tx.set(content, { message: JSON.parse(JSON.stringify(message)), createdAt: now() });
    return { attempts };
  });
  if (claim.blocked) await reportProblem(db, key, claim.blocked);
  return claim.result || transmit(db, key, message, { attempts: claim.attempts, retry });
};

/**
 * A waiting email can be overtaken: the trip was cancelled, or a newer quote went out. The customer
 * must not read the old news afterwards.
 */
const isOutOfDate = async (db, tx, id, email) => {
  if (email.relatedType !== 'bookings' || !email.relatedId || email.area !== 'sales') return false;
  const booking = (await tx.get(db.collection('bookings').doc(email.relatedId))).data();
  if (!booking) return false;
  const status = booking.status || 'pending';
  if (email.kind === 'booking_received') return status !== 'pending';
  if (email.kind === 'booking_status') return id !== `booking_${email.relatedId}_${status}`;
  if (email.kind === 'quote') return Boolean(booking.quote) && (status !== 'pending' || booking.quote.status !== 'sent' || id !== `quote_${email.relatedId}_${booking.quote.version}`);
  if (!['booking_changed', 'request_declined'].includes(email.kind)) return false;
  if (!['pending', 'confirmed'].includes(status)) return true;
  const others = (await tx.get(db.collection('emails').where('relatedId', '==', email.relatedId))).docs;
  return others.some((d) => d.id !== id && ['booking_changed', 'request_declined'].includes(d.data().kind) && d.data().createdAt.toMillis() > email.createdAt.toMillis());
};

/** One more attempt. Only one caller can claim it. */
const sendAgain = async (db, id, { nowMs = Date.now(), manual = false } = {}) => {
  const { record, content } = refs(db, id);
  const claim = await db.runTransaction(async (tx) => {
    const [snap, text] = await tx.getAll(record, content);
    const email = snap.data();
    if (!email) return null;
    const stuck = email.state === 'sending' && email.claimedAt && nowMs - email.claimedAt.toMillis() > STUCK_MS;
    const due = email.state === 'retry' && (manual || email.nextAttemptAt.toMillis() <= nowMs);
    if (!due && !stuck && !(manual && email.state === 'failed')) return null;
    if (!text.exists) {
      tx.update(record, { state: 'failed', nextAttemptAt: null, reason: 'The text is no longer kept. Send it again from the booking or customer.', updatedAt: now() });
      return null;
    }
    if (await isOutOfDate(db, tx, id, email)) {
      tx.update(record, { state: 'failed', nextAttemptAt: null, reason: 'Not sent: there is newer news about this booking.', updatedAt: now() });
      tx.delete(content);
      return null;
    }
    const attempts = manual ? 1 : email.attempts + 1;
    tx.update(record, { state: 'sending', attempts, claimedAt: at(nowMs), updatedAt: now() });
    return { attempts, message: text.data().message, retry: email.retry };
  });
  return claim ? transmit(db, id, claim.message, claim) : null;
};

/** Every hour: emails waiting for another attempt, and ones whose sender stopped halfway. */
const retryEmails = async (db, nowMs = Date.now()) => {
  const count = { sent: 0, queued: 0, failed: 0 };
  // Old text goes in any case: it can hold a private link.
  const old = await db.collection('emailContents').where('createdAt', '<', at(nowMs - 14 * 86400000)).limit(300).get();
  await Promise.all(old.docs.map((d) => d.ref.delete()));
  if (!mail.configured()) return count;
  const waiting = (await db.collection('emails').where('state', 'in', ['retry', 'sending']).limit(300).get()).docs
    .filter((d) => d.data().retry);
  const started = Date.now();
  for (const doc of waiting) {
    // The rest waits an hour, so a slow service cannot use up the time of the other rules.
    if (Date.now() - started > 90000) break;
    const result = await sendAgain(db, doc.id, { nowMs });
    if (result) count[result]++;
  }
  return count;
};

/** What a SendGrid report means for us. Opens and clicks are not followed. */
const EVENTS = { processed: 'accepted', deferred: 'deferred', delivered: 'delivered', dropped: 'dropped', spamreport: 'complained' };
const stateOf = (event) => {
  if (event.event === 'bounce') return event.type === 'blocked' ? 'refused' : 'bounced';
  // Own names only: "constructor" is not an event.
  return Object.hasOwn(EVENTS, event.event) ? EVENTS[event.event] : null;
};
const applyReport = async (db, event) => {
  const state = stateOf(event);
  const id = event.mailId;
  if (!state || typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,300}$/.test(id)) return false;
  const { record, content } = refs(db, id);
  const problem = await db.runTransaction(async (tx) => {
    const email = (await tx.get(record)).data();
    if (!email || RANK[state] <= RANK[email.state]) return null;
    const reason = PROBLEMS.includes(state) || state === 'deferred' ? String(event.reason || event.response || '').replace(/\S+@\S+/g, '(address)').slice(0, 300) : '';
    tx.update(record, { state, reason, nextAttemptAt: null, updatedAt: now(), ...(state === 'delivered' ? { deliveredAt: at(Number(event.timestamp) * 1000 || Date.now()) } : {}) });
    tx.delete(content);
    if (['bounced', 'complained'].includes(state)) tx.set(blockRef(db, email.to), { reason: state, createdAt: now() });
    return PROBLEMS.includes(state) ? email : null;
  });
  if (problem) await reportProblem(db, id, problem);
  return true;
};

/** Removes what we kept about emails to these addresses, and about these records: an alert to the team names the customer too. */
const eraseEmails = async (db, { addresses = [], relatedIds = [] }, writer) => {
  const found = new Set();
  const collect = async (field, value) => (await db.collection('emails').where(field, '==', value).get()).docs.forEach((d) => found.add(d.id));
  for (const address of addresses) {
    await collect('to', address);
    writer.delete(blockRef(db, address));
  }
  for (const id of relatedIds) await collect('relatedId', id);
  for (const id of found) Object.values(refs(db, id)).forEach((ref) => writer.delete(ref));
  return found.size;
};

module.exports = { sendEmail, sendAgain, retryEmails, applyReport, eraseEmails, stateOf, blockRef, RANK, WAIT_MINUTES };
