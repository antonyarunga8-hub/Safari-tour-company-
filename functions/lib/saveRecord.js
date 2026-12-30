/** Applies a record definition: role, values, allowed step, links, version, activity log. One transaction. */
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');
const { ValidationError, DOC_ID_RE } = require('./validation');
const { clean, phoneDigits } = require('./fields');
const { RECORDS, isLive } = require('./records');
const { ROLES } = require('./access');
const { automationSettings } = require('./crm');
const { notify } = require('./notify');
const { sendMail } = require('./health');
const mail = require('./email');
const audit = require('./audit');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const NEEDS_APPROVAL = 'Changes to the public website need a manager\'s approval. Save them as a draft and send them for review.';

const definitionOf = (type) => {
  const definition = Object.prototype.hasOwnProperty.call(RECORDS, type) ? RECORDS[type] : null;
  if (!definition) throw new ValidationError('type', 'This record type cannot be saved.');
  return definition;
};
const canWrite = (definition, actor, record) => {
  const areas = typeof definition.areas === 'function' ? definition.areas(record) : definition.areas;
  return areas.length === 0 || areas.some((area) => (area === 'admin' ? actor.isAdmin : actor.can(area)));
};

/** Reads every linked record and checks that it exists; staff must be active and hold the right role. */
const loadLinks = async (tx, definition, next, changes) => {
  const refs = {};
  for (const [name, field] of Object.entries(definition.fields)) {
    if (!next[name]) continue;
    if (field.collection) {
      const snap = await tx.get(db.collection(field.collection).doc(next[name]));
      if (!snap.exists && changes[name]) throw new ValidationError(name, `${field.label} no longer exists.`);
      refs[name] = snap.data() || {};
    } else if (field.area && changes[name]) {
      const person = (await tx.get(db.collection('staff').doc(next[name]))).data();
      const area = typeof field.area === 'function' ? field.area(next) : field.area;
      const allowed = person && person.active && (person.admin || area === 'general' || (person.roles || []).some((r) => (ROLES[r] || []).includes(area)));
      if (!allowed) throw new ValidationError(name, `${field.label}: this person is not active on that team.`);
    }
  }
  return refs;
};

const refuseTwin = async (tx, next, id) => {
  const customers = db.collection('customers');
  const matches = [];
  if (next.email) matches.push(...(await tx.get(customers.where('email', '==', next.email).limit(2))).docs);
  if (next.phone) matches.push(...(await tx.get(customers.where('phoneDigits', '==', phoneDigits(next.phone)).limit(2))).docs);
  // Addresses and numbers of merged profiles belong to the profile that was kept.
  if (next.email) matches.push(...(await tx.get(customers.where('otherEmails', 'array-contains', next.email).limit(2))).docs);
  if (next.phone) matches.push(...(await tx.get(customers.where('otherPhones', 'array-contains', phoneDigits(next.phone)).limit(2))).docs);
  if (matches.some((d) => d.id !== id)) refuse('Another customer already has this email or phone number.');
};

/** What a version holds: the editable fields only. */
const versionOf = (definition, record) => Object.fromEntries(Object.keys(definition.fields).map((k) => [k, record[k] === undefined ? null : record[k]]));
const revision = (type, id, definition, record, actorUid) => ({ collection: type, recordId: id, data: versionOf(definition, record), savedAt: now(), savedBy: actorUid });

const approvalNeeded = async (definition, actor) => Boolean(definition.publish) && !actor.can('manager') && (await automationSettings(db)).contentApproval;

/** `approved`: the approval step already happened. `alsoDelete`: a draft that this change replaces. */
const saveRecord = async (actor, input, { approved = false, alsoDelete = null, dryRun = false } = {}) => {
  const { type, id: givenId, data } = input || {};
  const definition = definitionOf(type);
  if (givenId !== undefined && givenId !== null && (typeof givenId !== 'string' || !DOC_ID_RE.test(givenId))) throw new ValidationError('id', 'Record is required.');
  const collection = db.collection(definition.collection || type);
  const fixed = definition.fixedId || givenId || null;
  const guarded = !approved && await approvalNeeded(definition, actor);

  const result = await db.runTransaction(async (tx) => {
    let ref = fixed ? collection.doc(fixed) : null;
    let snap = ref && await tx.get(ref);
    const creating = !snap || !snap.exists;
    const ownId = Boolean(definition.fixedId || (definition.allowId && givenId && definition.allowId(givenId)));
    if (creating && fixed && !ownId) throw new HttpsError('not-found', 'This record no longer exists.');
    if (creating && definition.noCreate) refuse('This record cannot be created here.');

    const before = creating ? null : snap.data();
    const changes = clean(definition.fields, data, creating);
    if (definition.adjust) definition.adjust({ before, changes });
    const next = { ...(before || {}), ...changes };
    if ((before && !canWrite(definition, actor, before)) || !canWrite(definition, actor, next)) {
      throw new HttpsError('permission-denied', 'Your role does not include this.');
    }
    const { steps } = definition;
    if (creating && definition.startsAs && !definition.startsAs.includes(next.status)) refuse(`A new record starts as ${definition.startsAs[0]}.`);
    if (before && steps && changes.status && changes.status !== before.status && !(steps[before.status] || []).includes(changes.status)) {
      refuse(`This cannot go from ${before.status.replace(/_/g, ' ')} to ${changes.status.replace(/_/g, ' ')}.`);
    }
    const fields = audit.changedFields(before, { ...(before || {}), ...changes });
    // Taking something offline is always allowed; showing something new is not.
    if (guarded && isLive(definition, next) && fields.length) refuse(NEEDS_APPROVAL);
    if (!ref) {
      const newId = definition.newId && definition.newId(next);
      if (definition.newId && !newId) throw new ValidationError('name', 'Use a name with letters or numbers.');
      ref = newId ? collection.doc(newId) : collection.doc();
      if (newId && (await tx.get(ref)).exists) refuse(definition.duplicate);
    }
    if (type === 'customers' && (creating || changes.email || changes.phone)) await refuseTwin(tx, next, ref.id);

    const refs = await loadLinks(tx, definition, next, changes);
    let siblings = [];
    if (definition.siblings) {
      const [field, value] = definition.siblings(next);
      siblings = (await tx.get(collection.where(field, '==', value))).docs.filter((d) => d.id !== ref.id).map((d) => d.data());
    }
    const context = { id: ref.id, before, next, changes, actor, creating, ownId, refs, siblings };
    if (definition.guard) definition.guard(context);
    if (dryRun) return { id: ref.id, unchanged: true };
    const derived = definition.derive ? definition.derive(context) : {};

    if (alsoDelete) tx.delete(alsoDelete);
    if (!creating && fields.length === 0) return { id: ref.id, before, next, unchanged: true };
    const worthKeeping = Array.isArray(definition.revisions) ? definition.revisions.some((f) => fields.includes(f)) : definition.revisions;
    if (worthKeeping && before) tx.set(db.collection('contentRevisions').doc(), revision(ref.parent.id, ref.id, definition, before, actor.actorUid));
    const stamp = { updatedAt: now(), updatedBy: actor.actorUid };
    if (creating) tx.set(ref, { ...(definition.defaults || {}), ...changes, ...derived, createdAt: now(), createdBy: actor.actorUid, ...stamp });
    else tx.update(ref, { ...changes, ...derived, ...stamp });
    const event = definition.log && definition.log(context);
    if (event) tx.set(db.collection(event[0]).doc(), { ...event[1], createdAt: now() });
    const moved = before && (changes.status || changes.stage) && (before.status !== next.status || before.stage !== next.stage);
    tx.set(db.collection('auditLogs').doc(), audit.entry({
      actorUid: actor.actorUid, actorEmail: actor.actorEmail,
      action: `${type}.${creating ? 'create' : 'update'}`,
      target: `${ref.parent.id}/${ref.id}`,
      details: {
        label: (definition.label && definition.label({ ...next, ...derived })) || null,
        fields,
        ...(moved ? { from: before.status || before.stage || null, to: next.status || next.stage || null } : {}),
      },
    }));
    return { id: ref.id, before, next, creating, notices: definition.after ? definition.after(context) : [] };
  });
  if (type === 'tasks' && !result.unchanged) await announceTask(actor, result);
  for (const [reason, notice] of result.notices || []) await notify(db, reason, notice);
  return { id: result.id };
};

const announceTask = async (actor, { id, before, next }) => {
  const { assigneeUid } = next;
  if (!assigneeUid || assigneeUid === actor.actorUid || (before && before.assigneeUid === assigneeUid)) return;
  await notify(db, `task_${id}`, { uid: assigneeUid, title: `New task: ${next.title}`, link: `#tasks/${id}` });
  const person = (await db.collection('staff').doc(assigneeUid).get()).data();
  const assigneeEmail = person && person.email ? await sendMail(mail.taskAssigned(person, next), { kind: 'task', relatedType: 'tasks', relatedId: id }) : 'no_address';
  await db.collection('tasks').doc(id).update({ assigneeEmail });
};

module.exports = { saveRecord, definitionOf, canWrite, approvalNeeded, revision, NEEDS_APPROVAL };
