const test = require('node:test');
const assert = require('node:assert/strict');
const { validateBooking, validateInquiry, validateSubscription } = require('../../functions/lib/validation');
const { canTransition, endDateFor, fingerprint, maxGuestsFor, newReference } = require('../../functions/lib/booking');
const { clientIp } = require('../../functions/lib/rateLimit');
const { bookingReceived, bookingAlert, bookingStatus } = require('../../functions/lib/email');
const { changedFields } = require('../../functions/lib/audit');

const NOW = new Date('2027-01-10T12:00:00Z');
const booking = (over = {}) => ({
  type: 'booking', packageId: 'package-kenya-big-five', startDate: '2027-06-01', guests: 2, roomType: 'lodge',
  name: 'Amina Otieno', email: 'Amina@Example.com', phone: '+254 700 000 000', specialRequests: '', termsAccepted: true, ...over,
});
const rejects = (over, field) => assert.throws(() => validateBooking(booking(over), NOW), (e) => e.field === field);

test('accepts a valid booking and normalises the email', () => {
  const result = validateBooking(booking(), NOW);
  assert.equal(result.customer.email, 'amina@example.com');
  assert.equal(result.guests, 2);
});

test('drops fields the client must not control', () => {
  const result = validateBooking(booking({ status: 'confirmed', totalPrice: 1, userId: 'someone', reference: 'X' }), NOW);
  for (const key of ['status', 'totalPrice', 'userId', 'reference']) assert.ok(!(key in result), key);
});

test('rejects invalid bookings with the field at fault', () => {
  rejects({ type: 'free' }, 'type');
  rejects({ packageId: '../users/x' }, 'packageId');
  rejects({ packageId: { $ne: 1 } }, 'packageId');
  rejects({ guests: 0 }, 'guests');
  rejects({ guests: 2.5 }, 'guests');
  rejects({ guests: '2' }, 'guests');
  rejects({ guests: 21 }, 'guests');
  rejects({ startDate: '2027-01-10' }, 'startDate');
  rejects({ startDate: '2026-12-01' }, 'startDate');
  rejects({ startDate: '2027-02-30' }, 'startDate');
  rejects({ startDate: '2035-01-01' }, 'startDate');
  rejects({ email: 'nope' }, 'email');
  rejects({ email: 'a@b.com, c@d.com' }, 'email');
  rejects({ phone: 'call me' }, 'phone');
  rejects({ phone: '' }, 'phone');
  rejects({ name: ' ' }, 'name');
  rejects({ specialRequests: 'x'.repeat(2001) }, 'specialRequests');
  rejects({ termsAccepted: false }, 'termsAccepted');
  rejects({ website: 'http://spam.test' }, 'form');
  assert.throws(() => validateBooking(null, NOW));
  assert.throws(() => validateBooking([], NOW));
});

test('quotes allow larger groups than bookings', () => {
  assert.equal(validateBooking(booking({ type: 'quote', guests: 50 }), NOW).guests, 50);
  rejects({ type: 'quote', guests: 51 }, 'guests');
});

test('control characters are removed so they cannot reach email headers', () => {
  assert.equal(validateBooking(booking({ name: 'Amina\r\nBcc: x@y.z' }), NOW).customer.name, 'AminaBcc: x@y.z');
});

test('validates inquiries and subscriptions', () => {
  const ok = { name: 'Amina', email: 'a@b.co', subject: 'custom', message: 'Hello, I would like a quote.' };
  assert.equal(validateInquiry(ok).phone, '');
  assert.throws(() => validateInquiry({ ...ok, message: 'short' }));
  assert.throws(() => validateInquiry({ ...ok, subject: 'anything' }));
  assert.throws(() => validateSubscription({ email: 'x' }));
});

test('booking status can only move forward', () => {
  assert.ok(canTransition('pending', 'confirmed'));
  assert.ok(canTransition(undefined, 'cancelled'));
  assert.ok(canTransition('confirmed', 'completed'));
  for (const [from, to] of [['pending', 'completed'], ['cancelled', 'confirmed'], ['completed', 'pending'], ['confirmed', 'pending'], ['pending', 'constructor']]) {
    assert.ok(!canTransition(from, to), `${from} to ${to}`);
  }
});

test('a 7-day safari ends on its seventh day, across month ends', () => {
  assert.equal(endDateFor('2027-06-01', 7), '2027-06-07');
  assert.equal(endDateFor('2028-02-27', 4), '2028-03-01');
  assert.equal(endDateFor('2027-06-01', undefined), '2027-06-01');
});

test('fingerprints separate different people and requests', () => {
  const a = validateBooking(booking(), NOW);
  const b = validateBooking(booking({ guests: 3 }), NOW);
  assert.equal(fingerprint(a, 'u1'), fingerprint({ ...a }, 'u1'));
  assert.notEqual(fingerprint(a, 'u1'), fingerprint(a, 'u2'));
  assert.notEqual(fingerprint(a, 'u1'), fingerprint(b, 'u1'));
});

test('references are well formed and group limits have a default', () => {
  assert.match(newReference(), /^WST-[2-9A-HJ-NP-Z]{8}$/);
  assert.equal(maxGuestsFor({}), 20);
  assert.equal(maxGuestsFor({ maxGuests: 6 }), 6);
});

test('a forged X-Forwarded-For entry is ignored', () => {
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '1.1.1.1, 203.0.113.9' } }), '203.0.113.9');
  assert.equal(clientIp({ headers: {}, socket: { remoteAddress: '::1' } }), '::1');
  assert.equal(clientIp(undefined), 'unknown');
});

test('emails escape customer input and never claim a request is confirmed', () => {
  const data = {
    type: 'booking', reference: 'WST-1', packageTitle: 'Mara', guests: 2, travelDates: 'x', totalPrice: 3000, status: 'pending',
    customer: { name: '<img src=x onerror=alert(1)>', email: 'a@b.co', phone: '1' }, specialRequests: '<script>1</script>',
  };
  const received = bookingReceived(data);
  // The only picture is our own logo. What the customer typed stays text.
  const pictures = received.html.match(/<img[^>]*>/g);
  assert.equal(pictures.length, 1);
  assert.match(pictures[0], /^<img src="https:\/\/safari-tour-701eb\.web\.app\/assets\/brand\/email-logo\.png" alt="Wild Safari Tours"/);
  assert.match(received.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(received.html, /not a confirmation yet/);
  assert.match(received.html, /USD 3,000/);
  assert.ok(!bookingAlert(data).html.includes('<script>'));
  assert.equal(bookingStatus(data), null);
  assert.match(bookingStatus({ ...data, status: 'confirmed' }).subject, /confirmed/);
});

test('audit ignores bookkeeping and server-calculated fields', () => {
  assert.deepEqual(changedFields({ title: 'a', rating: 1, updatedAt: 1 }, { title: 'b', rating: 2, updatedAt: 2 }), ['title']);
  assert.deepEqual(changedFields(null, { title: 'b', updatedBy: 'x' }), ['title']);
});
