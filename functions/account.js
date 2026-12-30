/** What people can do with their own login. */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { guarded } = require('./lib/access');

/**
 * For a lost phone or a shared computer. Other devices lose access when their current token runs out,
 * within an hour at most: Firebase tokens cannot be called back sooner.
 */
exports.signOutEverywhere = onCall(guarded('signOutEverywhere', async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Log in first.');
  await admin.auth().revokeRefreshTokens(request.auth.uid);
  return { done: true };
}));
