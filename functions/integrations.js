/** Connections to other services: what is set up, a live check, and SendGrid's delivery reports. */
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const crypto = require('crypto');
const admin = require('firebase-admin');

const { ValidationError, DOC_ID_RE, email } = require('./lib/validation');
const { guarded, requireAdmin, requireStaff } = require('./lib/access');
const { setting, publicKey, inspectAll } = require('./lib/config');
const { applyReport, sendAgain, blockRef } = require('./lib/outbox');
const { recordHealth, recordCheck } = require('./lib/health');
const audit = require('./lib/audit');
const whatsapp = require('./lib/whatsapp');

const db = admin.firestore();

/** Which connections have credentials. Administrators also see which settings are missing, never their values. */
exports.integrationStatus = onCall(guarded('integrationStatus', async (request) => {
  const { isAdmin } = requireStaff(request);
  const found = inspectAll();
  return { ...Object.fromEntries(Object.entries(found).map(([name, { ready }]) => [name, ready])), ...(isAdmin ? { details: found } : {}) };
}));

/** Asks SendGrid what this key may do. Sends nothing. */
const checkEmail = async (request = fetch) => {
  try {
    const response = await request('https://api.sendgrid.com/v3/scopes', { headers: { authorization: `Bearer ${setting('SENDGRID_API_KEY')}` }, signal: AbortSignal.timeout(15000) });
    if (response.status === 401 || response.status === 403) return { ok: false, detail: 'SendGrid does not accept this key.' };
    if (!response.ok) return { ok: false, detail: `SendGrid answered ${response.status}.` };
    const { scopes = [] } = await response.json();
    return scopes.includes('mail.send') ? { ok: true, detail: 'SendGrid accepts the key, and it may send email.' } : { ok: false, detail: 'This key may not send email. Create one with "Mail Send" access.' };
  } catch {
    return { ok: false, detail: 'SendGrid could not be reached.' };
  }
};
exports.checkConnections = onCall(guarded('checkConnections', async (request) => {
  requireAdmin(request);
  const found = inspectAll();
  const off = { ok: null, detail: 'Not set up.' };
  const [mail, wa] = await Promise.all([found.email.ready ? checkEmail() : off, found.whatsappSend.ready ? whatsapp.checkAccount() : off]);
  await recordCheck({ ...(mail.ok === null ? {} : { email: mail }), ...(wa.ok === null ? {} : { whatsapp: wa }) });
  return { email: mail, whatsapp: wa };
}));

/** SendGrid signs the time and the exact bytes it sent. */
const validSignature = (rawBody, signature, timestamp) => {
  const key = publicKey(setting('SENDGRID_WEBHOOK_PUBLIC_KEY'));
  if (!key || !rawBody || typeof signature !== 'string' || typeof timestamp !== 'string') return false;
  try {
    return crypto.verify('sha256', Buffer.concat([Buffer.from(timestamp), rawBody]), key, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
};
exports.emailWebhook = onRequest(async (req, res) => {
  if (!setting('SENDGRID_WEBHOOK_PUBLIC_KEY')) return res.status(503).send('Not configured');
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');
  if (!validSignature(req.rawBody, req.get('x-twilio-email-event-webhook-signature'), req.get('x-twilio-email-event-webhook-timestamp'))) return res.status(403).send('Forbidden');
  try {
    const events = Array.isArray(req.body) ? req.body : [];
    let known = 0;
    // Repeats and late reports change nothing: an email only moves forward (lib/outbox.js).
    for (const event of events) if (event && typeof event === 'object' && await applyReport(db, event)) known++;
    if (events.some((e) => e && e.event === 'account_status_change' && e.type !== 'reactivate')) {
      logger.error('SendGrid has limited our account');
      await recordHealth('email', 'failed');
    }
    if (known) await recordHealth('emailTracking', 'received');
    return res.status(200).send('OK');
  } catch (error) {
    logger.error('Email webhook failed', error);
    return res.status(500).send('Error');
  }
});

/** "again": one more attempt. "allow": a manager says that an address that refused our email works now. */
exports.emailAction = onCall(guarded('emailAction', async (request) => {
  const { action, id } = request.data || {};
  if (action === 'allow') {
    const actor = requireStaff(request, 'manager');
    await blockRef(db, email(request.data)).delete();
    await db.collection('auditLogs').add(audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'email.allow', target: 'emailBlocks' }));
    return { allowed: true };
  }
  if (action !== 'again') throw new ValidationError('action', 'This action is not known.');
  requireStaff(request);
  if (typeof id !== 'string' || !DOC_ID_RE.test(id)) throw new ValidationError('id', 'Email is required.');
  const record = (await db.collection('emails').doc(id).get()).data();
  if (!record) throw new HttpsError('not-found', 'This email no longer exists.');
  const actor = requireStaff(request, record.area === 'staff' ? 'manager' : record.area);
  if (!inspectAll().email.ready) throw new HttpsError('failed-precondition', 'Email is not connected.');
  const result = await sendAgain(db, id, { manual: true });
  if (!result) throw new HttpsError('failed-precondition', 'This email cannot be sent again from here. Send a new one from the booking or customer.');
  await db.collection('auditLogs').add(audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'email.again', target: `emails/${id}`, details: { result } }));
  return { result };
}));

