const crypto = require('crypto');
const { Timestamp } = require('firebase-admin/firestore');
const { DAY_MS, DEFAULT_MAX_GUESTS } = require('./validation');

const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const canTransition = (from, to) => (TRANSITIONS[from || 'pending'] || []).includes(to);

// A 7-day safari starting on the 1st ends on the 7th.
const endDateFor = (startDate, durationDays) => {
  const days = Math.max(1, Math.floor(Number(durationDays) || 1));
  return new Date(Date.parse(`${startDate}T00:00:00Z`) + (days - 1) * DAY_MS).toISOString().slice(0, 10);
};

const maxGuestsFor = (pkg) => {
  const max = Number(pkg.maxGuests);
  return Number.isInteger(max) && max > 0 ? max : DEFAULT_MAX_GUESTS;
};

// No 0/O/1/I/L, so a reference can be read out over the phone.
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newReference = () => {
  let code = '';
  for (let i = 0; i < 8; i++) code += REFERENCE_ALPHABET[crypto.randomInt(REFERENCE_ALPHABET.length)];
  return `WST-${code}`;
};

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Only a byte-for-byte identical request from the same user maps to the same fingerprint,
// so a repeat never reveals somebody else's booking.
const fingerprint = (request, userId) => hash(JSON.stringify([
  request.type, request.packageId, request.guests, request.startDate, request.roomType,
  request.customer.name, request.customer.email, request.customer.phone, request.specialRequests, userId || '', ...(request.extras.length ? [request.extras] : []),
]));

/** Prices come from the package, never from the browser. */
const priceExtras = (pkg, names, guests) => names.map((name) => {
  const extra = (pkg.extras || []).find((e) => e.name === name);
  if (!extra) return null;
  const { priceUsd, per } = extra;
  return { name, priceUsd, per, totalUsd: per === 'group' ? priceUsd : priceUsd * guests };
});
const extrasTotal = (extras) => (extras || []).reduce((sum, e) => sum + (Number(e.totalUsd) || 0), 0);

/** Why these dates cannot be offered, or null. `confirmed` holds the confirmed trips on the same safari. */
const dateProblem = (pkg, { startDate, endDate, guests }, confirmed = []) => {
  const closed = (pkg.unavailable || []).find((p) => p.from <= endDate && p.to >= startDate);
  if (closed) return `This safari is not offered from ${closed.from} to ${closed.to}. Please choose other dates.`;
  const capacity = Number(pkg.capacity);
  if (!capacity) return null;
  const taken = confirmed.filter((b) => b.startDate && b.startDate <= endDate && (b.endDate || b.startDate) >= startDate).reduce((sum, b) => sum + (Number(b.guests) || 0), 0);
  return taken + guests > capacity ? `This safari is full on these dates (${Math.max(0, capacity - taken)} places left). Please choose other dates.` : null;
};

/** One line of the booking's history. Customers can read it, so it never names a staff member. */
const event = (type, by, extra = {}) => ({ type, by, at: Timestamp.now(), ...extra });

module.exports = {
  priceExtras, extrasTotal, dateProblem, event, TRANSITIONS, canTransition, endDateFor, maxGuestsFor, newReference, hash, fingerprint };
