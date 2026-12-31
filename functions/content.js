/**
 * Working copies of website content. A public record is never edited in place by accident:
 * changes wait in contentDrafts until they are published, approved, scheduled or thrown away.
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');
const { ValidationError, DOC_ID_RE, text } = require('./lib/validation');
const { clean, isDate } = require('./lib/fields');
const { isLive } = require('./lib/records');
const { guarded, requireStaff, requireAdmin } = require('./lib/access');
const { saveRecord, definitionOf, canWrite, approvalNeeded, NEEDS_APPROVAL } = require('./lib/saveRecord');
const { notify } = require('./lib/notify');
const { instant } = require('./lib/dates');
const audit = require('./lib/audit');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const PAGE_OF = { packages: 'packages', destinations: 'destinations', pages: 'pages', gallery: 'gallery', faqs: 'faqs', teamProfiles: 'people', offers: 'offers' };

const publishNow = (actor, type, id, draft, ref) => {
  const { publish } = definitionOf(type);
  return saveRecord(actor, { type, id, data: { ...(draft ? draft.data : {}), [publish.field]: publish.on } }, { approved: true, alsoDelete: draft ? ref : null });
};

exports.contentAction = onCall(guarded('contentAction', async (request) => {
  const { type, id, action } = request.data || {};
  const actor = requireStaff(request, 'content');
  const definition = definitionOf(type);
  if (!definition.publish) throw new ValidationError('type', 'This is not website content.');
  if (typeof id !== 'string' || !DOC_ID_RE.test(id)) throw new ValidationError('id', 'Record is required.');
  if (!canWrite(definition, actor, {})) throw new HttpsError('permission-denied', 'Your role does not include this.');
  const ref = db.collection('contentDrafts').doc(`${type}_${id}`);
  const [draftSnap, recordSnap] = await db.getAll(ref, db.collection(definition.collection || type).doc(id));
  const draft = draftSnap.data();
  const record = recordSnap.data();
  const ownId = definition.allowId && definition.allowId(id);
  if (!record && !ownId) throw new HttpsError('not-found', 'This record no longer exists.');
  const label = (definition.label && definition.label({ ...record, ...(draft && draft.data) })) || type;
  const link = `#${PAGE_OF[type]}/${id}`;
  const stamp = { updatedAt: now(), updatedBy: actor.actorUid };
  const base = { type, recordId: id, label, data: draft ? draft.data : {}, live: isLive(definition, record), note: '', publishAt: null };
  const log = (name, details = {}) => db.collection('auditLogs').add(audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: `content.${name}`, target: `${type}/${id}`, details: { label, ...details } }));
  const mustBeApproved = await approvalNeeded(definition, actor);

  if (action === 'save') {
    // Checked field by field now; publishing rules are checked when it goes live.
    const changes = clean(definition.fields, request.data.data, !record);
    delete changes[definition.publish.field];
    await ref.set({ ...base, data: { ...base.data, ...changes }, state: 'draft', submittedBy: null, ...stamp });
    await log('draft', { fields: Object.keys(changes) });
    return { state: 'draft' };
  }
  if (action === 'submit') {
    await publishCheck(actor, type, id, draft);
    await ref.set({ ...base, state: 'in_review', submittedBy: actor.actorUid, ...stamp });
    await notify(db, `content_${type}_${id}_${Date.now()}`, { area: 'manager', except: actor.actorUid, title: `Website change to review: ${label}`, link });
    await log('submit');
    return { state: 'in_review' };
  }
  if (action === 'return') {
    if (!actor.can('manager')) throw new HttpsError('permission-denied', 'Only a manager can send work back.');
    if (!draft || draft.state !== 'in_review') refuse('This is not waiting for review.');
    const note = text(request.data, 'note', { min: 1, max: 1000, label: 'What needs to change', multiline: true });
    await ref.update({ state: 'changes_requested', note, ...stamp });
    if (draft.submittedBy) await notify(db, `returned_${type}_${id}_${Date.now()}`, { uid: draft.submittedBy, title: `Changes requested: ${label}`, link });
    await log('return');
    return { state: 'changes_requested' };
  }
  if (action === 'publish') {
    if (mustBeApproved) refuse(NEEDS_APPROVAL);
    await publishNow(actor, type, id, draft, ref);
    if (draft && draft.submittedBy) await notify(db, `published_${type}_${id}_${Date.now()}`, { uid: draft.submittedBy, except: actor.actorUid, title: `Published: ${label}`, link });
    return { state: 'published' };
  }
  if (action === 'schedule') {
    if (mustBeApproved) refuse(NEEDS_APPROVAL);
    const { date, hour } = request.data;
    if (!isDate(date) || !Number.isInteger(hour) || hour < 0 || hour > 23) throw new ValidationError('date', 'Choose a date and an hour.');
    const at = instant(date, hour);
    if (at <= Date.now()) throw new ValidationError('date', 'Choose a time in the future.');
    await publishCheck(actor, type, id, draft);
    await ref.set({ ...base, state: 'scheduled', publishAt: Timestamp.fromMillis(at), scheduledBy: actor.actorUid, submittedBy: (draft && draft.submittedBy) || null, ...stamp });
    await log('schedule', { date, hour });
    return { state: 'scheduled' };
  }
  if (action === 'unschedule' || action === 'discard') {
    if (!draft) refuse('There is no draft.');
    if (action === 'discard') await ref.delete();
    else await ref.update({ state: 'draft', publishAt: null, ...stamp });
    await log(action);
    return { state: action === 'discard' ? null : 'draft' };
  }
  throw new ValidationError('action', 'This action is not known.');
}));

/** Runs every publishing rule without saving, so problems show before review or on schedule. */
const publishCheck = (actor, type, id, draft) => {
  const { publish } = definitionOf(type);
  return saveRecord(actor, { type, id, data: { ...(draft ? draft.data : {}), [publish.field]: publish.on } }, { approved: true, dryRun: true });
};

/** Called every hour. A draft that cannot be published goes back to its author with the reason. */
const publishDue = async (now_ = Date.now()) => {
  const due = await db.collection('contentDrafts').where('publishAt', '<=', Timestamp.fromMillis(now_)).get();
  const result = { published: 0, failed: 0 };
  for (const doc of due.docs) {
    const draft = doc.data();
    if (draft.state !== 'scheduled') continue;
    try {
      await publishNow(audit.systemActor(draft.scheduledBy), draft.type, draft.recordId, draft, doc.ref);
      result.published++;
    } catch (error) {
      logger.error('Scheduled publishing failed', { draft: doc.id, message: error.message });
      result.failed++;
      await doc.ref.update({ state: 'draft', publishAt: null, note: `Not published on schedule: ${error instanceof HttpsError || error instanceof ValidationError ? error.message : 'something went wrong on our side.'}`, updatedAt: now() });
      await notify(db, `schedule_failed_${doc.id}_${now_}`, { uid: draft.scheduledBy, title: `Not published on schedule: ${draft.label}`, link: `#${PAGE_OF[draft.type]}/${draft.recordId}` });
    }
  }
  return result;
};

/** Brings back deleted content as a draft. */
exports.restoreContent = onCall(guarded('restoreContent', async (request) => {
  const actor = requireAdmin(request);
  const { revisionId } = request.data || {};
  if (typeof revisionId !== 'string' || !DOC_ID_RE.test(revisionId)) throw new ValidationError('revisionId', 'Choose a version.');
  const ref = db.collection('contentRevisions').doc(revisionId);
  const saved = (await ref.get()).data();
  if (!saved || !saved.deleted) throw new HttpsError('not-found', 'This version no longer exists.');
  const definition = definitionOf(saved.collection);
  const target = db.collection(saved.collection).doc(saved.recordId);
  const { publish } = definition;
  await db.runTransaction(async (tx) => {
    if ((await tx.get(target)).exists) refuse('This content exists already.');
    tx.set(target, { ...saved.data, ...(saved.extra || {}), [publish.field]: publish.off, createdAt: now(), createdBy: actor.actorUid, updatedAt: now(), updatedBy: actor.actorUid });
    tx.update(ref, { deleted: false, restoredAt: now() });
    tx.set(db.collection('auditLogs').doc(), audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'content.restore', target: `${saved.collection}/${saved.recordId}`, details: { label: saved.label || null } }));
  });
  return { type: saved.collection, id: saved.recordId };
}));

exports.publishDue = publishDue;
