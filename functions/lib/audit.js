const { FieldValue } = require('firebase-admin/firestore');

/** WhatsApp conversations are filed by phone number, and a number must not live on in the log. */
const withoutPhone = (target) => String(target || '').replace(/wa_\d+/g, 'wa_hidden');
const entry = ({ action, target, actorUid, actorEmail, details }) => ({
  action,
  target: withoutPhone(target),
  actorUid: actorUid || null,
  actorEmail: actorEmail || null,
  details: details || {},
  createdAt: FieldValue.serverTimestamp(),
});

/** Names of top-level fields that differ, ignoring bookkeeping and server-computed ones. */
const IGNORED = ['updatedAt', 'updatedBy', 'moderatedAt', 'rating', 'reviewCount', 'moderationNote', 'verifiedBooking'];
const changedFields = (before, after) => {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  return [...keys]
    .filter((key) => !IGNORED.includes(key))
    .filter((key) => JSON.stringify((before || {})[key]) !== JSON.stringify((after || {})[key]))
    .sort();
};

/** Work done by the schedule. It acts for the person who approved it. */
const systemActor = (uid = null) => ({ actorUid: uid, actorEmail: null, isAdmin: true, isStaff: true, can: () => true });

module.exports = { entry, changedFields, systemActor };
