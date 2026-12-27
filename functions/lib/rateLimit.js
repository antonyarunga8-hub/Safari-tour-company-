const { Timestamp } = require('firebase-admin/firestore');
const { hash } = require('./booking');

const HOUR_MS = 60 * 60 * 1000;

// Google's front end appends the real client address as the last X-Forwarded-For entry.
// Earlier entries come from the caller and can be forged.
const clientIp = (rawRequest) => {
  const header = rawRequest && rawRequest.headers && rawRequest.headers['x-forwarded-for'];
  if (typeof header === 'string' && header.trim()) return header.split(',').pop().trim();
  return (rawRequest && rawRequest.socket && rawRequest.socket.remoteAddress) || 'unknown';
};

/**
 * Fixed-window counters. Keys are hashed so no raw address or email is stored.
 * Returns false when any limit is already used up.
 */
const consume = async (db, limits, now = Date.now()) => db.runTransaction(async (tx) => {
  const refs = limits.map(({ key }) => db.collection('rateLimits').doc(hash(key)));
  const snaps = await tx.getAll(...refs);
  const next = snaps.map((snap) => {
    const data = snap.data();
    const active = data && data.expireAt.toMillis() > now;
    return active
      ? { count: data.count + 1, expireAt: data.expireAt }
      : { count: 1, expireAt: Timestamp.fromMillis(now + HOUR_MS) };
  });
  if (next.some((entry, i) => entry.count > limits[i].max)) return false;
  next.forEach((entry, i) => tx.set(refs[i], entry));
  return true;
});

module.exports = { clientIp, consume };
