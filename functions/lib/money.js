/** Sums and comparisons for payment records. Counted in cents, so nothing is lost to rounding. */
const METHODS = ['bank', 'mpesa', 'card_terminal', 'cash', 'cheque', 'other'];
const CURRENCIES = ['USD', 'KES', 'EUR', 'GBP'];
const cents = (value) => Math.round((Number(value) || 0) * 100);
const fromCents = (value) => value / 100;
const sum = (rows) => rows.reduce((total, r) => total + cents(r.amountUsd), 0);

/** What a booking has received and promised back. Always worked out from the records, never stored as a total. */
const balance = (payments, refunds, totalPrice) => {
  const received = sum(payments.filter((p) => p.status === 'recorded'));
  const returned = sum(refunds.filter((r) => r.status === 'paid'));
  const promised = sum(refunds.filter((r) => ['requested', 'approved'].includes(r.status)));
  return {
    received: fromCents(received), returned: fromCents(returned), promised: fromCents(promised),
    refundable: fromCents(Math.max(0, received - returned - promised)),
    due: totalPrice ? fromCents(cents(totalPrice) - received + returned) : null,
  };
};

const keyOf = (reference) => String(reference || '').replace(/\s+/g, '').toUpperCase();
/**
 * Compares our records with a bank or M-Pesa statement. It changes nothing: a person decides what to do.
 * `records`: { id, reference, amount, currency }. `rows`: { reference, amount, currency }. Money going out is negative.
 */
const reconcile = (records, rows) => {
  const open = new Map();
  records.forEach((r) => { const k = keyOf(r.reference); open.set(k, [...(open.get(k) || []), r]); });
  const result = { matched: [], different: [], onlyStatement: [], onlyRecords: [] };
  for (const row of rows) {
    const candidates = open.get(keyOf(row.reference)) || [];
    if (!candidates.length) { result.onlyStatement.push(row); continue; }
    const exact = candidates.findIndex((r) => cents(r.amount) === cents(row.amount) && r.currency === row.currency);
    const [record] = candidates.splice(Math.max(exact, 0), 1);
    if (exact >= 0) result.matched.push({ record, row });
    else result.different.push({ record, row });
  }
  result.onlyRecords = [...open.values()].flat();
  return result;
};

module.exports = { METHODS, CURRENCIES, cents, balance, reconcile, keyOf };
