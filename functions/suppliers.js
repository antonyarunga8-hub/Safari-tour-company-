/** Supplier contact history, documents and the private page where a supplier sends papers. */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { ValidationError, DOC_ID_RE, text } = require('./lib/validation');
const { F, clean, isDate } = require('./lib/fields');
const { guarded, requireStaff } = require('./lib/access');
const { today, addDays } = require('./lib/dates');
const { PUBLIC_CALL, limitOrThrow } = require('./lib/publicCall');
const { sendMail } = require('./lib/health');
const links = require('./lib/links');
const mail = require('./lib/email');
const audit = require('./lib/audit');
const crm = require('./lib/crm');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const DOCUMENT_KINDS = ['registration', 'licence', 'insurance', 'tax', 'agreement', 'rates', 'photo', 'other'];
const MAX_BYTES = 5 * 1024 * 1024;
// Files travel inside one request, and the platform limits its size.
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const TYPES = {
  'application/pdf': ['pdf', (b) => b.subarray(0, 5).toString('latin1') === '%PDF-'],
  'image/jpeg': ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  'image/png': ['png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
};
const supplierRef = (data) => {
  if (!data || typeof data.supplierId !== 'string' || !DOC_ID_RE.test(data.supplierId)) throw new ValidationError('supplierId', 'Supplier is required.');
  return db.collection('suppliers').doc(data.supplierId);
};
const mustExist = async (ref) => {
  const supplier = (await ref.get()).data();
  if (!supplier) throw new HttpsError('not-found', 'This supplier no longer exists.');
  return supplier;
};
const logEntry = (actor, action, id, details) => audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action, target: `suppliers/${id}`, details });

/** note: for staff only. contact: a call, email or message. information: asks the supplier for something. */
exports.supplierContact = onCall(guarded('supplierContact', async (request) => {
  const actor = requireStaff(request, 'suppliers');
  const { kind } = request.data || {};
  const ref = supplierRef(request.data);
  if (!['note', 'contact', 'information'].includes(kind)) throw new ValidationError('kind', 'Choose what to record.');
  const body = text(request.data, 'body', { min: 3, max: 3000, label: 'Text', multiline: true });
  const contact = kind === 'contact' ? clean({
    channel: F.choice('Channel', { required: true, of: ['phone', 'email', 'whatsapp', 'meeting'] }), direction: F.choice('Direction', { required: true, of: ['in', 'out'] }),
  }, { channel: request.data.channel, direction: request.data.direction }, true) : { channel: null, direction: kind === 'note' ? 'internal' : 'out' };
  const supplier = await mustExist(ref);
  if (kind === 'information' && ['rejected'].includes(supplier.status)) refuse('This supplier was rejected. Start a new review first.');

  const batch = db.batch();
  batch.set(db.collection('supplierEvents').doc(), { supplierId: ref.id, kind, body, ...contact, by: actor.actorUid, createdAt: now() });
  let result = {};
  if (kind === 'information') {
    const link = await links.linkFor(db, 'supplier', ref.id);
    const email = supplier.email ? await sendMail(mail.supplierRequest(supplier, body, link), { kind: 'supplier_request', area: 'suppliers', relatedType: 'suppliers', relatedId: ref.id }) : 'no_address';
    batch.update(ref, { informationRequest: { message: body, status: 'open', askedAt: now(), email }, updatedAt: now(), updatedBy: actor.actorUid });
    batch.set(db.collection('auditLogs').doc(), logEntry(actor, 'suppliers.information', ref.id, { label: supplier.name }));
    result = { link, email };
  }
  await batch.commit();
  return result;
}));

/** Records a paper that staff uploaded, so that it can be checked and its expiry watched. */
exports.addSupplierDocument = onCall(guarded('addSupplierDocument', async (request) => {
  const actor = requireStaff(request, 'suppliers');
  const ref = supplierRef(request.data);
  const input = clean({
    kind: F.choice('Kind of document', { required: true, of: DOCUMENT_KINDS }), path: F.text('File', { required: true, max: 400 }), fileName: F.text('File name', { required: true, max: 200 }), expiryDate: F.date('Expiry date'),
  }, Object.fromEntries(Object.entries(request.data).filter(([k]) => k !== 'supplierId')), true);
  if (!input.path.startsWith(`supplier-docs/${ref.id}/`)) throw new ValidationError('path', 'This file belongs to another supplier.');
  const supplier = await mustExist(ref);
  if (!(await admin.storage().bucket().file(input.path).exists())[0]) refuse('The file was not uploaded.');
  const doc = await db.collection('supplierDocuments').add({ supplierId: ref.id, ...input, status: 'received', note: '', sentBy: 'staff', uploadedBy: actor.actorUid, reviewedBy: null, reviewedAt: null, createdAt: now() });
  await db.collection('auditLogs').add(logEntry(actor, 'suppliers.document', ref.id, { label: supplier.name, kind: input.kind }));
  return { id: doc.id };
}));

/** A person looked at the paper. An accepted licence or insurance sets the expiry date that reminders use. */
exports.reviewSupplierDocument = onCall(guarded('reviewSupplierDocument', async (request) => {
  const actor = requireStaff(request, 'suppliers');
  const { documentId, status } = request.data || {};
  if (typeof documentId !== 'string' || !DOC_ID_RE.test(documentId)) throw new ValidationError('documentId', 'Document is required.');
  if (!['accepted', 'refused'].includes(status)) throw new ValidationError('status', 'Accept or refuse the document.');
  const note = text(request.data, 'note', { min: status === 'refused' ? 3 : 0, max: 500, label: 'Reason', multiline: true });
  const expiryDate = request.data.expiryDate || null;
  if (expiryDate && !isDate(expiryDate)) throw new ValidationError('expiryDate', 'Choose a valid expiry date.');
  const ref = db.collection('supplierDocuments').doc(documentId);
  await db.runTransaction(async (tx) => {
    const document = (await tx.get(ref)).data();
    if (!document) throw new HttpsError('not-found', 'This document no longer exists.');
    const supplier = db.collection('suppliers').doc(document.supplierId);
    const known = (await tx.get(supplier)).data();
    const expires = ['licence', 'insurance'].includes(document.kind);
    if (status === 'accepted' && expires) {
      if (!expiryDate) throw new ValidationError('expiryDate', 'Enter the expiry date shown on the document.');
      if (expiryDate < today()) throw new ValidationError('expiryDate', 'This document has expired.');
      if (known) tx.update(supplier, { [`${document.kind}Expiry`]: expiryDate, updatedAt: now(), updatedBy: actor.actorUid });
    }
    tx.update(ref, { status, note, expiryDate: expiryDate || document.expiryDate || null, reviewedBy: actor.actorUid, reviewedAt: now() });
    tx.set(db.collection('supplierEvents').doc(), { supplierId: document.supplierId, kind: 'document', body: `${document.fileName}: ${status}${note ? `. ${note}` : ''}`, channel: null, direction: 'internal', by: actor.actorUid, createdAt: now() });
    tx.set(db.collection('auditLogs').doc(), logEntry(actor, `suppliers.document_${status}`, document.supplierId, { label: (known && known.name) || null, kind: document.kind }));
  });
  return { status };
}));

// ---------------------------------------------------------------- The supplier's own page

const openPage = async (request) => {
  await limitOrThrow(db, request, 'supplier-page', null, { perIp: 60 });
  const { supplierId, key } = request.data || {};
  const ref = db.collection('suppliers').doc(await links.requireKey(db, 'supplier', { id: supplierId, key }));
  const supplier = (await ref.get()).data();
  if (!supplier) throw new HttpsError('not-found', links.NOT_FOUND);
  return { ref, supplier };
};
const isOpen = (supplier) => Boolean(supplier.informationRequest && supplier.informationRequest.status === 'open');

exports.getSupplierRequest = onCall(PUBLIC_CALL, guarded('getSupplierRequest', async (request) => {
  const { ref, supplier } = await openPage(request);
  const documents = (await db.collection('supplierDocuments').where('supplierId', '==', ref.id).get()).docs.map((d) => d.data()).filter((d) => d.sentBy === 'supplier');
  return {
    name: supplier.name, open: isOpen(supplier), message: isOpen(supplier) ? supplier.informationRequest.message : '',
    documents: documents.map(({ kind, fileName, status, note }) => ({ kind, fileName, status, note: status === 'refused' ? note : '' })),
  };
}));

exports.answerSupplierRequest = onCall({ ...PUBLIC_CALL, memory: '512MiB' }, guarded('answerSupplierRequest', async (request) => {
  const { ref, supplier } = await openPage(request);
  if (!isOpen(supplier)) refuse('We are not waiting for anything from you right now. Thank you.');
  const message = text(request.data, 'message', { max: 3000, label: 'Message', multiline: true });
  const files = request.data.files === undefined ? [] : request.data.files;
  if (!Array.isArray(files) || files.length > 5) throw new ValidationError('files', 'Send up to 5 documents at a time.');
  if (!files.length && !message) throw new ValidationError('message', 'Add a document or write a message.');
  const ready = files.map((file) => {
    if (!file || !DOCUMENT_KINDS.includes(file.kind)) throw new ValidationError('files', 'Say what each document is.');
    const type = Object.prototype.hasOwnProperty.call(TYPES, file.contentType) ? TYPES[file.contentType] : null;
    const bytes = typeof file.data === 'string' && file.data.length < MAX_BYTES * 1.4 ? Buffer.from(file.data, 'base64') : null;
    // The content has to match the declared type, whatever the file is called.
    if (!type || !bytes || !bytes.length || bytes.length > MAX_BYTES || !type[1](bytes)) throw new ValidationError('files', 'Use PDF, JPEG or PNG files smaller than 5 MB.');
    const name = text({ n: file.name }, 'n', { max: 200, label: 'File name' }).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/\.[^.]*$/, '').slice(-60) || 'document';
    return { kind: file.kind, contentType: file.contentType, bytes, fileName: `${name}.${type[0]}` };
  });
  if (ready.reduce((sum, f) => sum + f.bytes.length, 0) > MAX_TOTAL_BYTES) throw new ValidationError('files', 'These files are larger than 20 MB together. Send fewer files.');
  const held = (await db.collection('supplierDocuments').where('supplierId', '==', ref.id).get()).size;
  if (held + ready.length > 40) refuse('We already have many documents from you. Please contact us.');

  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
  const batch = db.batch();
  for (const [i, file] of ready.entries()) {
    const path = `supplier-docs/${ref.id}/${stamp}-${i}-${file.fileName}`;
    await admin.storage().bucket().file(path).save(file.bytes, { resumable: false, metadata: { contentType: file.contentType, contentDisposition: 'attachment' } });
    batch.set(db.collection('supplierDocuments').doc(), { supplierId: ref.id, kind: file.kind, path, fileName: file.fileName, expiryDate: null, status: 'received', note: '', sentBy: 'supplier', uploadedBy: null, reviewedBy: null, reviewedAt: null, createdAt: now() });
  }
  batch.set(db.collection('supplierEvents').doc(), { supplierId: ref.id, kind: 'contact', body: `${ready.length ? `Sent ${ready.map((f) => f.fileName).join(', ')}. ` : ''}${message}`.trim(), channel: 'website', direction: 'in', by: null, createdAt: now() });
  batch.update(ref, { 'informationRequest.status': 'answered', 'informationRequest.answeredAt': now(), updatedAt: now() });
  await batch.commit();
  await crm.addTask(db, `supplier_answer_${ref.id}_${stamp}`, { title: `Check what ${supplier.name} sent`, area: 'suppliers', type: 'supplier_answer', assigneeUid: supplier.ownerUid || null, dueDate: addDays(today(), 2), relatedType: 'suppliers', relatedId: ref.id });
  return { received: ready.length };
}));
