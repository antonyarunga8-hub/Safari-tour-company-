/** The same sums as functions/lib/money.js; a test compares the two. */
const cents = (value) => Math.round((Number(value) || 0) * 100);
const sum = (rows) => rows.reduce((total, r) => total + cents(r.amountUsd), 0);
export const balance = (payments, refunds, totalPrice) => {
  const received = sum(payments.filter((p) => p.status === 'recorded'));
  const returned = sum(refunds.filter((r) => r.status === 'paid'));
  const promised = sum(refunds.filter((r) => ['requested', 'approved'].includes(r.status)));
  return { received: received / 100, returned: returned / 100, promised: promised / 100, refundable: Math.max(0, received - returned - promised) / 100, due: totalPrice ? (cents(totalPrice) - received + returned) / 100 : null };
};
/** Lines pasted from a statement: reference, then amount, separated by a tab, semicolon or comma. */
export const readStatement = (text) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, i) => {
  const cut = line.match(/^(.+?)\s*[\t;,]\s*"?(-?\s*[\d][\d,' ]*(?:\.\d{1,2})?)"?$/);
  const amount = cut ? Number(cut[2].replace(/[,' ]/g, '')) : NaN;
  if (!Number.isFinite(amount)) throw Object.assign(new Error(`Line ${i + 1} is not a reference and an amount: ${line.slice(0, 60)}`), { code: 'invalid-argument' });
  return { reference: cut[1].replace(/^"|"$/g, ''), amount };
});
