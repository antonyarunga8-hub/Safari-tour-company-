const crypto = require('crypto');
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
  request.customer.name, request.customer.email, request.customer.phone, request.specialRequests, userId || '',
]));

module.exports = { TRANSITIONS, canTransition, endDateFor, maxGuestsFor, newReference, hash, fingerprint };
