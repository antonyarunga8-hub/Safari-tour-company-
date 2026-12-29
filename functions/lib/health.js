const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const mail = require('./email');

/** Keeps the last real result of each connection, so the portal can show what has actually worked. */
const recordHealth = async (name, result) => {
  if (!['sent', 'received', 'failed'].includes(result)) return;
  await admin.firestore().doc('system/integrations')
    .set({ [name]: { [result === 'failed' ? 'lastFailure' : 'lastSuccess']: FieldValue.serverTimestamp() } }, { merge: true });
};
const sendMail = async (message) => {
  const result = await mail.send(message);
  await recordHealth('email', result);
  return result;
};
module.exports = { recordHealth, sendMail };
