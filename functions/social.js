/** Posts one approved content item, once. */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { ValidationError, DOC_ID_RE } = require('./lib/validation');
const { guarded, requireStaff } = require('./lib/access');
const { adapterFor } = require('./lib/social');
const { SITE } = require('./lib/links');
const audit = require('./lib/audit');
const crm = require('./lib/crm');
const { today } = require('./lib/dates');

const db = admin.firestore();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };

exports.publishSocial = onCall({ timeoutSeconds: 120 }, guarded('publishSocial', async (request) => {
  const actor = requireStaff(request, 'marketing_lead');
  const { id, notPosted } = request.data || {};
  if (typeof id !== 'string' || !DOC_ID_RE.test(id)) throw new ValidationError('id', 'Content item is required.');
  if (((await db.doc('settings/social').get()).data() || {}).posting !== true) refuse('Posting from the portal is switched off. Post it yourself, then add its address.');
  const ref = db.collection('contentItems').doc(id);
  const attempt = Timestamp.now();
  const item = await db.runTransaction(async (tx) => {
    const found = (await tx.get(ref)).data();
    if (!found) throw new HttpsError('not-found', 'This item no longer exists.');
    if (found.status !== 'approved') refuse('Only approved content can be posted.');
    const adapter = adapterFor(found.channel);
    if (!adapter || !adapter.ready()) refuse('This channel is not connected. Post it yourself, then add its address.');
    if (found.dependsOnId) {
      const first = (await tx.get(db.collection('contentItems').doc(found.dependsOnId))).data();
      if (first && first.status !== 'published') refuse(`"${first.title}" has to be published first.`);
    }
    const { state, at } = found.posting || {};
    // Longer than this function may run, so nobody posts again while the first attempt is still under way.
    if (state === 'sending' && Date.now() - at.toMillis() < 180000) refuse('This item is being posted right now. Try again in a few minutes.');
    if (['sending', 'unknown'].includes(state) && notPosted !== true) refuse('An earlier attempt gave no clear answer. Look on the Page first. If the post is there, add its address.');
    tx.update(ref, { posting: { state: 'sending', at: attempt, by: actor.actorUid } });
    return found;
  });

  const link = new URL(item.linkPath || '/', SITE);
  Object.entries({ source: item.channel, medium: 'social', campaign: item.campaignId, content: id }).forEach(([k, v]) => v && link.searchParams.set(`utm_${k}`, v));
  const answer = await adapterFor(item.channel).publish({
    text: [item.caption, item.hashtags].filter(Boolean).join('\n\n'), link: link.href, imageUrl: item.imageUrl ? new URL(item.imageUrl, SITE).href : '',
  });
  const state = answer.ok ? 'posted' : answer.outcome;
  const batch = db.batch();
  batch.update(ref, {
    posting: { state, at: attempt, by: actor.actorUid, ...(answer.reason ? { reason: answer.reason } : {}), ...(answer.postId ? { postId: answer.postId } : {}) },
    ...(answer.ok ? { status: 'published', publishedUrl: answer.url, publishedBy: actor.actorUid, publishedAt: FieldValue.serverTimestamp() } : {}),
  });
  batch.set(db.collection('auditLogs').doc(), audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'social.publish', target: `contentItems/${id}`, details: { label: item.title, channel: item.channel, result: state } }));
  await batch.commit();
  if (state === 'unknown') {
    await crm.addTask(db, `social_unclear_${id}_${attempt.toMillis()}`, {
      title: `Check whether this was posted: ${item.title}`, details: 'The network gave no clear answer. Look on the Page. If the post is there, add its address to the item. If not, post it again.',
      area: 'marketing', type: 'social', priority: 'high', dueDate: today(), relatedType: 'contentItems', relatedId: id,
    });
  }
  return { result: state, ...(answer.reason ? { reason: answer.reason } : {}), ...(answer.url ? { url: answer.url } : {}) };
}));
