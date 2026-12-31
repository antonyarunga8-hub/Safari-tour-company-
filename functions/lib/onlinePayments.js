/**
 * Online payments. NOT CONNECTED: no provider is chosen, so the list below is empty, no page offers payment
 * and no web address accepts payment reports. This file holds the part that is the same for every provider,
 * so that the rules about money are settled and tested before a provider is added. See docs/PAYMENTS-ARCHITECTURE.md.
 *
 * A provider is { createCheckout(payment), readEvent(rawBody, headers) }. readEvent checks the signature and returns
 * { id, reference, status: 'succeeded' | 'failed', amount, currency }.
 */
const { FieldValue } = require('firebase-admin/firestore');
const { cents } = require('./money');

const PROVIDERS = Object.freeze({});
const isReady = () => Object.keys(PROVIDERS).length > 0;

/**
 * Applies one signed report to the payment that our server created before. Returns what happened.
 * A repeated report changes nothing. An unknown payment is never created from a report. A different amount or
 * currency is never accepted: it waits for a person.
 */
const applyPaymentEvent = (db, provider, event) => db.runTransaction(async (tx) => {
  const seen = db.collection('paymentEvents').doc(`${provider}_${event.id}`);
  const ref = db.collection('payments').doc(`${provider}_${event.reference}`);
  const [before, snap] = await tx.getAll(seen, ref);
  if (before.exists) return 'repeated';
  const payment = snap.data();
  const done = (result, changes) => {
    tx.set(seen, { provider, paymentId: ref.id, status: event.status, result, receivedAt: FieldValue.serverTimestamp() });
    if (changes) tx.update(ref, { ...changes, updatedAt: FieldValue.serverTimestamp() });
    return result;
  };
  if (!payment) return done('unknown');
  // A late failure cannot undo money that arrived.
  if (payment.status === 'recorded') return done('ignored');
  if (event.status === 'failed') return done('failed', { status: 'failed' });
  if (event.status !== 'succeeded') return done('ignored');
  if (cents(event.amount) !== cents(payment.amount) || event.currency !== payment.currency) return done('mismatch', { status: 'mismatch', reportedAmount: event.amount, reportedCurrency: event.currency });
  return done('recorded', { status: 'recorded', receivedAt: FieldValue.serverTimestamp() });
});

module.exports = { isReady, applyPaymentEvent };
