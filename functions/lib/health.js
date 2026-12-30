const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { sendEmail } = require('./outbox');

/** Keeps the last real result of each connection, so the portal can show what has actually worked. */
const recordHealth = async (name, result) => {
  if (!['sent', 'received', 'failed'].includes(result)) return;
  await admin.firestore().doc('system/integrations')
    .set({ [name]: { [result === 'failed' ? 'lastFailure' : 'lastSuccess']: FieldValue.serverTimestamp() } }, { merge: true });
};
/** `about`: what the email is and which record it belongs to. See lib/outbox.js. */
const sendMail = async (message, about) => {
  const result = await sendEmail(admin.firestore(), message, about);
  await recordHealth('email', result === 'queued' ? 'failed' : result);
  return result;
};
/** The last time somebody pressed "Check now", and what the service answered. */
const recordCheck = (checks) => (Object.keys(checks).length ? admin.firestore().doc('system/integrations').set(
  Object.fromEntries(Object.entries(checks).map(([name, { ok, detail }]) => [name, { check: { ok, detail, at: FieldValue.serverTimestamp() } }])), { merge: true },
) : null);
module.exports = { recordHealth, recordCheck, sendMail };
