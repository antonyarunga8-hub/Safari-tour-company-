const { setGlobalOptions } = require('firebase-functions/v2');
const { onDocumentCreated, onDocumentWritten, onDocumentUpdated, onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { onObjectFinalized } = require('firebase-functions/v2/storage');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { Filter } = require('bad-words');
const sharp = require('sharp');
const path = require('path');

const {
  ValidationError, DOC_ID_RE, DAY_MS, validateBooking, validateInquiry, validateSubscription, text, email,
} = require('./lib/validation');
const { canTransition, endDateFor, maxGuestsFor, newReference, hash, fingerprint } = require('./lib/booking');
const { clientIp, consume } = require('./lib/rateLimit');
const mail = require('./lib/email');
const audit = require('./lib/audit');
const { guarded, requireAdmin, requireStaff } = require('./lib/access');

admin.initializeApp();
const db = admin.firestore();
const crm = require('./lib/crm');
const { sendMail } = require('./lib/health');

// Caps cost and load if a public endpoint is flooded.
setGlobalOptions({ maxInstances: 10 });

Object.assign(exports, require('./operations'));

// Set ENFORCE_APP_CHECK=true once App Check is registered for the web app in the Firebase console.
const PUBLIC_CALL = { enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' };

const limitOrThrow = async (request, scope, emailAddress) => {
  const allowed = await consume(db, [
    { key: `${scope}:ip:${clientIp(request.rawRequest)}`, max: 10 },
    { key: `${scope}:email:${emailAddress}`, max: 5 },
  ]);
  if (!allowed) {
    logger.warn('Rate limit reached', { scope });
    throw new HttpsError('resource-exhausted', 'Too many requests. Please try again in an hour or contact us directly.');
  }
};

// ---------------------------------------------------------------- Public endpoints

exports.createBooking = onCall(PUBLIC_CALL, guarded('createBooking', async (request) => {
  const input = validateBooking(request.data);
  const userId = request.auth ? request.auth.uid : null;
  await limitOrThrow(request, 'booking', input.customer.email);

  const packageSnap = await db.collection('packages').doc(input.packageId).get();
  const pkg = packageSnap.data();
  if (!pkg || pkg.isActive === false) {
    throw new HttpsError('failed-precondition', 'This safari cannot be requested online right now. Please contact us directly.');
  }
  const isQuote = input.type === 'quote';
  const maxGuests = maxGuestsFor(pkg);
  if (!isQuote && input.guests > maxGuests) {
    throw new HttpsError('invalid-argument', `This safari takes up to ${maxGuests} travellers. Request a custom quote for a larger group.`, { field: 'guests' });
  }
  const pricePerPerson = Number(pkg.priceFrom);
  if (!isQuote && !(pricePerPerson > 0)) {
    throw new HttpsError('failed-precondition', 'This safari has no published price. Please request a custom quote.');
  }

  const endDate = endDateFor(input.startDate, pkg.durationDays);
  const lockRef = db.collection('submissionLocks').doc(fingerprint(input, userId));
  const bookingRef = db.collection('bookings').doc();
  const reference = newReference();

  return db.runTransaction(async (tx) => {
    const lock = (await tx.get(lockRef)).data();
    if (lock && lock.expireAt.toMillis() > Date.now()) {
      return { reference: lock.reference, duplicate: true, status: 'pending' };
    }
    tx.set(bookingRef, {
      ...input,
      reference,
      packageTitle: pkg.title || input.packageId,
      travelDates: `${input.startDate} to ${endDate}`,
      endDate,
      pricePerPerson: isQuote ? null : pricePerPerson,
      totalPrice: isQuote ? null : pricePerPerson * input.guests,
      currency: 'USD',
      status: 'pending',
      userId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(lockRef, { reference, expireAt: Timestamp.fromMillis(Date.now() + DAY_MS) });
    return {
      reference,
      duplicate: false,
      status: 'pending',
      totalPrice: isQuote ? null : pricePerPerson * input.guests,
    };
  });
}));

exports.sendContactInquiry = onCall(PUBLIC_CALL, guarded('sendContactInquiry', async (request) => {
  const inquiry = validateInquiry(request.data);
  await limitOrThrow(request, 'inquiry', inquiry.email);

  const ref = await db.collection('inquiries').add({
    ...inquiry,
    status: 'new',
    createdAt: FieldValue.serverTimestamp(),
  });
  const [customer, team] = await Promise.all([
    sendMail(mail.inquiryReceived(inquiry)),
    sendMail(mail.inquiryAlert(inquiry)),
  ]);
  await ref.update({ notifications: { customer, admin: team } });
  return { message: 'Inquiry received.' };
}));

exports.subscribeNewsletter = onCall(PUBLIC_CALL, guarded('subscribeNewsletter', async (request) => {
  const { email: address } = validateSubscription(request.data);
  await limitOrThrow(request, 'newsletter', address);
  const ref = db.collection('newsletterSubscribers').doc(hash(address));
  // The answer is the same for new and existing addresses, so it cannot be used to look people up.
  if (!(await ref.get()).exists) {
    await ref.set({ email: address, source: 'website', createdAt: FieldValue.serverTimestamp() });
  }
  return { message: 'Subscribed.' };
}));

// ---------------------------------------------------------------- Admin endpoints

exports.updateBooking = onCall(guarded('updateBooking', async (request) => {
  const actor = requireStaff(request, 'sales');
  const data = request.data || {};
  if (typeof data.bookingId !== 'string' || !DOC_ID_RE.test(data.bookingId)) {
    throw new ValidationError('bookingId', 'Booking is required.');
  }
  const ref = db.collection('bookings').doc(data.bookingId);

  return db.runTransaction(async (tx) => {
    const booking = (await tx.get(ref)).data();
    if (!booking) throw new HttpsError('not-found', 'This booking no longer exists.');
    const from = booking.status || 'pending';
    const changes = {};

    if (data.totalPrice !== undefined) {
      if (booking.type !== 'quote' || from !== 'pending') {
        throw new HttpsError('failed-precondition', 'Only pending quotes can be priced.');
      }
      if (typeof data.totalPrice !== 'number' || !(data.totalPrice > 0) || data.totalPrice > 10000000) {
        throw new ValidationError('totalPrice', 'Enter a valid quoted total.');
      }
      changes.totalPrice = data.totalPrice;
    }
    // Customers can read their own booking, so staff notes live in an admin-only collection.
    const note = data.adminNote === undefined
      ? undefined
      : text(data, 'adminNote', { max: 2000, label: 'Note', multiline: true });
    if (data.status !== undefined && data.status !== from) {
      if (!canTransition(from, data.status)) {
        throw new HttpsError('failed-precondition', `A ${from} booking cannot be changed to ${data.status}.`);
      }
      if (booking.type === 'quote' && data.status === 'confirmed' && !(changes.totalPrice || booking.totalPrice)) {
        throw new HttpsError('failed-precondition', 'Enter the quoted total before confirming.');
      }
      changes.status = data.status;
    }
    const fields = [...Object.keys(changes), ...(note === undefined ? [] : ['adminNote'])];
    if (fields.length === 0) return { status: from };

    const stamp = { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.actorUid };
    if (Object.keys(changes).length > 0) tx.update(ref, { ...changes, ...stamp });
    if (note !== undefined) tx.set(db.collection('bookingNotes').doc(data.bookingId), { note, ...stamp });
    tx.set(db.collection('auditLogs').doc(), audit.entry({
      ...actor,
      action: changes.status ? `booking.${changes.status}` : 'booking.update',
      target: `bookings/${data.bookingId}`,
      details: {
        reference: booking.reference || null,
        fields,
        ...(changes.status ? { from, to: changes.status } : {}),
      },
    }));
    return { status: changes.status || from };
  });
}));

const DELETABLE = [
  'bookings', 'inquiries', 'reviews', 'packages', 'gallery',
  'customers', 'leads', 'tasks', 'conversations', 'messageTemplates', 'suppliers', 'bookingServices', 'destinations', 'pages', 'campaigns', 'contentItems',
];
/** Records that would be left pointing at nothing. The deletion is refused until they are dealt with. */
const BLOCKED_BY = {
  campaigns: ['contentItems', 'campaignId', 'This campaign still has content. Delete or move the content first, or cancel the campaign.'],
  suppliers: ['bookingServices', 'supplierId', 'This supplier is linked to bookings. Suspend them instead, so the history stays complete.'],
};
/** Personal history that goes with the record. Bookings and inquiries stay until they are deleted themselves. */
const removeLinked = async (collection, id) => {
  const writer = db.bulkWriter();
  if (collection === 'conversations') await db.recursiveDelete(db.collection('conversations').doc(id).collection('messages'), writer);
  if (collection === 'customers') {
    for (const name of ['interactions', 'leads', 'conversations']) {
      const linked = await db.collection(name).where('customerId', '==', id).get();
      for (const doc of linked.docs) {
        if (name === 'conversations') await db.recursiveDelete(doc.ref);
        else writer.delete(doc.ref);
      }
    }
  }
  if (collection === 'bookings') (await db.collection('bookingServices').where('bookingId', '==', id).get()).docs.forEach((doc) => writer.delete(doc.ref));
  if (['customers', 'leads', 'bookings', 'conversations', 'suppliers', 'campaigns', 'contentItems'].includes(collection)) {
    (await db.collection('tasks').where('relatedId', '==', id).get()).docs.forEach((doc) => writer.delete(doc.ref));
  }
  if (collection === 'suppliers') await admin.storage().bucket().deleteFiles({ prefix: `supplier-docs/${id}/` });
  if (['pages', 'destinations'].includes(collection)) {
    const old = await db.collection('contentRevisions').where('recordId', '==', id).get();
    old.docs.filter((doc) => doc.data().collection === collection).forEach((doc) => writer.delete(doc.ref));
  }
  await writer.close();
};

exports.deleteRecord = onCall(guarded('deleteRecord', async (request) => {
  const actor = requireAdmin(request);
  const { collection, id } = request.data || {};
  if (!DELETABLE.includes(collection)) throw new ValidationError('collection', 'This record type cannot be deleted.');
  if (typeof id !== 'string' || !DOC_ID_RE.test(id)) throw new ValidationError('id', 'Record is required.');
  const ref = db.collection(collection).doc(id);
  if (BLOCKED_BY[collection]) {
    const [linked, field, message] = BLOCKED_BY[collection];
    if (!(await db.collection(linked).where(field, '==', id).limit(1).get()).empty) throw new HttpsError('failed-precondition', message);
  }

  await db.runTransaction(async (tx) => {
    const record = (await tx.get(ref)).data();
    if (!record) throw new HttpsError('not-found', 'This record no longer exists.');
    tx.delete(ref);
    if (collection === 'bookings') tx.delete(db.collection('bookingNotes').doc(id));
    tx.set(db.collection('auditLogs').doc(), audit.entry({
      ...actor,
      action: `${collection}.delete`,
      target: `${collection}/${id}`,
      // No customer details: a deleted record should not live on in the log.
      details: { label: collection === 'leads' ? null : record.reference || record.title || record.caption || null, status: record.status || null },
    }));
  });
  await removeLinked(collection, id);
  return { deleted: true };
}));

exports.setAdminRole = onCall(guarded('setAdminRole', async (request) => {
  const actor = requireAdmin(request);
  const data = request.data || {};
  const address = email(data);
  const grant = data.admin !== false;

  let user;
  try {
    user = await admin.auth().getUserByEmail(address);
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      throw new HttpsError('not-found', 'No account uses that email. Ask them to sign up first.');
    }
    throw error;
  }
  if (!grant && user.uid === actor.actorUid) {
    throw new HttpsError('failed-precondition', 'You cannot remove your own administrator access.');
  }
  if (grant && !user.emailVerified) {
    throw new HttpsError('failed-precondition', 'That account has not verified its email address yet.');
  }

  await admin.auth().setCustomUserClaims(user.uid, { ...user.customClaims, admin: grant });
  // Forces a new token, so removed access stops working when the current one expires (within an hour).
  if (!grant) await admin.auth().revokeRefreshTokens(user.uid);
  await db.collection('users').doc(user.uid).set({
    role: grant ? 'admin' : 'customer',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  const staffRef = db.collection('staff').doc(user.uid);
  const roles = (user.customClaims && user.customClaims.roles) || [];
  const profile = (await staffRef.get()).data();
  if (grant || profile) {
    await staffRef.set({
      name: user.displayName || address, title: '', responsibilities: '', createdAt: FieldValue.serverTimestamp(), ...profile,
      email: address, admin: grant, roles, active: grant || roles.length > 0, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.actorUid,
    });
  }
  await db.collection('auditLogs').add(audit.entry({
    ...actor,
    action: grant ? 'admin.grant' : 'admin.revoke',
    target: `users/${user.uid}`,
    details: { email: address },
  }));
  return { message: grant ? `${address} is now an administrator.` : `${address} is no longer an administrator.` };
}));

// ---------------------------------------------------------------- Booking emails

exports.onBookingCreate = onDocumentCreated('bookings/{bookingId}', async (event) => {
  if (!event.data) return;
  // A fault in the CRM must not stop the customer's email.
  await crm.intakeBooking(db, event.params.bookingId, event.data.data()).catch((error) => logger.error('CRM intake failed', error));
  // Read again: events can be delivered more than once and must not send mail twice.
  const booking = (await event.data.ref.get()).data();
  if (!booking || booking.notifications || !booking.customer || !booking.customer.email) return;
  const [customer, team] = await Promise.all([
    sendMail(mail.bookingReceived(booking)),
    sendMail(mail.bookingAlert(booking)),
  ]);
  await event.data.ref.update({ notifications: { customer, admin: team } });
  logger.info('Booking processed', { bookingId: event.params.bookingId, customer, admin: team });
});

exports.onBookingStatusChange = onDocumentUpdated('bookings/{bookingId}', async (event) => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  if (before.status === after.status) return;
  await crm.followBookingStatus(db, event.params.bookingId, after).catch((error) => logger.error('CRM update failed', error));
  if (!after.customer || !after.customer.email) return;
  const message = mail.bookingStatus(after);
  if (!message) return;
  const result = await sendMail(message);
  logger.info('Booking status email', { bookingId: event.params.bookingId, status: after.status, result });
});

// ---------------------------------------------------------------- Reviews

exports.onReviewCreate = onDocumentCreated('reviews/{reviewId}', async (event) => {
  if (!event.data) return;
  const review = event.data.data();
  const profane = new Filter().isProfane(`${review.name || ''} ${review.comment || ''}`);

  let verifiedBooking = false;
  if (review.userId && review.packageId) {
    const completed = await db.collection('bookings')
      .where('userId', '==', review.userId)
      .where('packageId', '==', review.packageId)
      .where('status', '==', 'completed')
      .limit(1)
      .get();
    verifiedBooking = !completed.empty;
  }
  await db.runTransaction(async (tx) => {
    // This can run late: never undo a decision an administrator has already made.
    const current = await tx.get(event.data.ref);
    if (!current.exists) return;
    const reject = profane && current.data().status === 'pending';
    tx.update(event.data.ref, {
      verifiedBooking,
      ...(reject ? { status: 'rejected', moderationNote: 'Profanity detected by automated filter.' } : {}),
    });
  });
});

const recalculateRating = async (packageId) => {
  if (!packageId) return;
  const packageRef = db.collection('packages').doc(packageId);
  await db.runTransaction(async (tx) => {
    const pkg = await tx.get(packageRef);
    if (!pkg.exists) return;
    const approved = await tx.get(db.collection('reviews')
      .where('packageId', '==', packageId)
      .where('status', '==', 'approved'));
    const ratings = approved.docs.map((doc) => Number(doc.data().rating)).filter((n) => n >= 1 && n <= 5);
    const average = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    tx.update(packageRef, { rating: Math.round(average * 10) / 10, reviewCount: ratings.length });
  });
};

exports.onReviewUpdate = onDocumentUpdated('reviews/{reviewId}', async (event) => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  if ((before.status === 'approved') !== (after.status === 'approved')) await recalculateRating(after.packageId);
});

exports.onReviewDelete = onDocumentDeleted('reviews/{reviewId}', async (event) => {
  const review = event.data && event.data.data();
  if (review && review.status === 'approved') await recalculateRating(review.packageId);
});

// ---------------------------------------------------------------- Audit of direct admin edits
// Rules force `updatedBy` to be the caller's own uid. Deletes are audited in deleteRecord.

const auditEdits = (collection) => onDocumentWritten(`${collection}/{id}`, async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  if (!after || !after.updatedBy) return;
  // The other settings are saved through saveRecord, which writes its own entry.
  if (collection === 'settings' && event.params.id !== 'public') return;
  const fields = audit.changedFields(before, after);
  if (fields.length === 0) return;
  const statusChanged = before && fields.includes('status');
  // The event id makes a redelivered event overwrite its own entry.
  await db.collection('auditLogs').doc(event.id).set(audit.entry({
    actorUid: after.updatedBy,
    action: `${collection}.${before ? 'update' : 'create'}`,
    target: `${collection}/${event.params.id}`,
    details: {
      label: after.title || after.caption || null,
      fields,
      ...(statusChanged ? { from: before.status || null, to: after.status || null } : {}),
    },
  }));
});

exports.auditPackages = auditEdits('packages');
exports.auditGallery = auditEdits('gallery');
exports.auditReviews = auditEdits('reviews');
exports.auditInquiries = auditEdits('inquiries');
exports.auditSettings = auditEdits('settings');

// ---------------------------------------------------------------- Media

const IMAGE_VARIANTS = [
  { suffix: '_thumb', width: 400, quality: 80 },
  { suffix: '_medium', width: 800, quality: 85 },
  { suffix: '_full', width: 1600, quality: 90 },
];

exports.resizeImage = onObjectFinalized({ memory: '512MiB' }, async (event) => {
  const { bucket: bucketName, name: filePath, contentType } = event.data;
  const parsed = path.posix.parse(filePath);
  // Supplier documents are private and stay as they were uploaded.
  if (!/^(packages|gallery|hero|content|marketing)\//.test(filePath)) return;
  if (IMAGE_VARIANTS.some(({ suffix }) => parsed.name.endsWith(suffix))) return;
  if (!contentType || !contentType.startsWith('image/')) return;

  const bucket = admin.storage().bucket(bucketName);
  const [original] = await bucket.file(filePath).download();
  for (const { suffix, width, quality } of IMAGE_VARIANTS) {
    const resized = await sharp(original).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer();
    await bucket.file(path.posix.join(parsed.dir, `${parsed.name}${suffix}.webp`)).save(resized, {
      resumable: false,
      metadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' },
    });
  }
});

// Search indexing is not implemented. The catalogue is small enough to filter in the browser.
exports.syncSearchIndex = onDocumentWritten('packages/{packageId}', (event) => {
  logger.debug('syncSearchIndex: no search provider configured', { packageId: event.params.packageId });
});
