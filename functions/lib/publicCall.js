const { HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const { clientIp, consume } = require('./rateLimit');

// Set ENFORCE_APP_CHECK=true once App Check is registered for the web app in the Firebase console.
const PUBLIC_CALL = { enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' };

const limitOrThrow = async (db, request, scope, emailAddress, { perIp = 10, perEmail = 5 } = {}) => {
  const allowed = await consume(db, [
    { key: `${scope}:ip:${clientIp(request.rawRequest)}`, max: perIp },
    ...(emailAddress ? [{ key: `${scope}:email:${emailAddress}`, max: perEmail }] : []),
  ]);
  if (!allowed) {
    logger.warn('Rate limit reached', { scope });
    throw new HttpsError('resource-exhausted', 'Too many requests. Please try again in an hour or contact us directly.');
  }
};
module.exports = { PUBLIC_CALL, limitOrThrow };
