/** Booking requests, quotes, amendments and the customer's own trip page. */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const { ValidationError, DOC_ID_RE, DAY_MS, ROOM_TYPES, validateBooking, startDate: futureDate, oneOf, extraNames, text } = require('./lib/validation');
const { F, clean, isDate } = require('./lib/fields');
const { canTransition, endDateFor, maxGuestsFor, newReference, fingerprint, priceExtras, extrasTotal, dateProblem, event } = require('./lib/booking');
const { today, addDays } = require('./lib/dates');
const { PUBLIC_CALL, limitOrThrow } = require('./lib/publicCall');
const { guarded, requireStaff } = require('./lib/access');
const links = require('./lib/links');
const audit = require('./lib/audit');
const mail = require('./lib/email');
const crm = require('./lib/crm');
const { notify } = require('./lib/notify');
const { sendMail } = require('./lib/health');
const { askAboutRefund } = require('./lib/refunds');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const bookingRef = (data) => {
  if (!data || typeof data.bookingId !== 'string' || !DOC_ID_RE.test(data.bookingId)) throw new ValidationError('bookingId', 'Booking is required.');
  return db.collection('bookings').doc(data.bookingId);
};
const confirmedOn = async (tx, packageId, exceptId) => (await tx.get(db.collection('bookings').where('packageId', '==', packageId).where('status', '==', 'confirmed'))).docs
  .filter((d) => d.id !== exceptId).map((d) => d.data());
const logEntry = (actor, action, id, details) => audit.entry({ actorUid: actor.actorUid, actorEmail: actor.actorEmail, action, target: `bookings/${id}`, details });
const usd = (value) => {
  if (typeof value !== 'number' || !(value > 0) || value > 10000000) throw new ValidationError('totalPrice', 'Enter a valid quoted total.');
  return Math.round(value * 100) / 100;
};
const aboutBooking = (id, kind, emailId = null) => ({ id: emailId, kind, area: 'sales', relatedType: 'bookings', relatedId: id });
const range = (start, end) => ({ startDate: start, endDate: end, travelDates: `${start} to ${end}` });

exports.createBooking = onCall(PUBLIC_CALL, guarded('createBooking', async (request) => {
  const { extras: extraNamesAsked, ...input } = validateBooking(request.data);
  const userId = request.auth ? request.auth.uid : null;
  await limitOrThrow(db, request, 'booking', input.customer.email);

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
  const extras = priceExtras(pkg, extraNamesAsked, input.guests);
  if (extras.includes(null)) throw new ValidationError('extras', 'One of the optional extras is no longer offered. Please reload the page.');

  const endDate = endDateFor(input.startDate, pkg.durationDays);
  const lockRef = db.collection('submissionLocks').doc(fingerprint({ ...input, extras: extraNamesAsked }, userId));
  const ref = db.collection('bookings').doc();
  const reference = newReference();
  const key = links.newKey();
  const totalPrice = isQuote ? null : pricePerPerson * input.guests + extrasTotal(extras);

  return db.runTransaction(async (tx) => {
    const lock = (await tx.get(lockRef)).data();
    // A repeat gets the reference it already had, but not the private link.
    if (lock && lock.expireAt.toMillis() > Date.now()) return { reference: lock.reference, duplicate: true, status: 'pending' };
    const problem = dateProblem(pkg, { startDate: input.startDate, endDate, guests: input.guests }, pkg.capacity ? await confirmedOn(tx, input.packageId) : []);
    // A quote request may ask for anything; staff check the dates before they price it.
    if (problem && !isQuote) throw new ValidationError('startDate', problem);
    tx.set(ref, {
      ...input,
      extras,
      reference,
      packageTitle: pkg.title || input.packageId,
      ...range(input.startDate, endDate),
      pricePerPerson: isQuote ? null : pricePerPerson,
      totalPrice,
      currency: 'USD',
      status: 'pending',
      userId,
      customerId: null,
      ownerUid: null,
      history: [event('received', 'customer')],
      createdAt: now(),
      updatedAt: now(),
    });
    tx.set(links.keyRef(db, 'booking', ref.id), links.keyRecord(key));
    tx.set(lockRef, { reference, expireAt: Timestamp.fromMillis(Date.now() + DAY_MS) });
    return { reference, duplicate: false, status: 'pending', totalPrice, trip: `${ref.id}.${key}` };
  });
}));

// ---------------------------------------------------------------- Staff

const TRIP_INFO = {
  meetingPoint: F.text('Meeting point', { max: 300 }),
  pickupTime: F.text('Pick-up time', { max: 60 }),
  contactName: F.text('Contact during the trip', { max: 100 }),
  contactPhone: F.phone('Phone during the trip'),
  accommodation: F.text('Where they stay', { max: 1500, multiline: true }),
  notes: F.text('Good to know', { max: 3000, multiline: true }),
};
const ACCEPTED_BY = ['phone', 'email', 'whatsapp', 'in_person'];

exports.updateBooking = onCall(guarded('updateBooking', async (request) => {
  const data = request.data || {};
  // Operations staff prepare confirmed trips. Prices, status and ownership belong to sales.
  const onlyTrip = Object.keys(data).every((key) => ['bookingId', 'tripInfo'].includes(key));
  const actor = requireStaff(request, 'sales', ...(onlyTrip ? ['operations'] : []));
  const ref = bookingRef(data);

  const { notice, cancelled, startDate, ...result } = await db.runTransaction(async (tx) => {
    const booking = (await tx.get(ref)).data();
    if (!booking) throw new HttpsError('not-found', 'This booking no longer exists.');
    const from = booking.status || 'pending';
    const changes = {};
    const events = [];

    if (data.totalPrice !== undefined) {
      if (booking.type !== 'quote' || from !== 'pending') refuse('Only pending quotes can be priced.');
      if (booking.quote && booking.quote.status === 'accepted' && data.totalPrice !== booking.totalPrice) refuse('The customer has accepted this quote. Send a new quote to change the price.');
      changes.totalPrice = usd(data.totalPrice);
      // The customer answers the total they were sent, so it only changes with a new quote or an agreement staff record.
      if (booking.quote && booking.quote.status === 'sent' && changes.totalPrice !== booking.quote.total && !(data.status === 'confirmed' && ACCEPTED_BY.includes(data.acceptedBy))) refuse('The customer is looking at this quote. Send a new quote to change the price.');
    }
    if (data.ownerUid !== undefined && data.ownerUid !== (booking.ownerUid || null)) {
      if (data.ownerUid !== null) {
        const person = typeof data.ownerUid === 'string' && DOC_ID_RE.test(data.ownerUid) && (await tx.get(db.collection('staff').doc(data.ownerUid))).data();
        if (!person || !person.active || !(person.admin || (person.roles || []).some((r) => ['sales', 'manager'].includes(r)))) throw new ValidationError('ownerUid', 'This person is not active on the sales team.');
      }
      changes.ownerUid = data.ownerUid;
    }
    if (data.tripInfo !== undefined) {
      if (['cancelled'].includes(from)) refuse('This booking is cancelled.');
      changes.tripInfo = { ...(booking.tripInfo || {}), ...clean(TRIP_INFO, data.tripInfo, false) };
    }
    // Customers can read their own booking, so staff notes live in a staff-only collection.
    const note = data.adminNote === undefined ? undefined : text(data, 'adminNote', { max: 2000, label: 'Note', multiline: true });
    if (data.status !== undefined && data.status !== from) {
      if (!canTransition(from, data.status)) refuse(`A ${from} booking cannot be changed to ${data.status}.`);
      if (data.status === 'confirmed') {
        if (booking.type === 'quote') {
          if (!(changes.totalPrice || booking.totalPrice)) refuse('Enter the quoted total before confirming.');
          if (!(booking.quote && booking.quote.status === 'accepted')) {
            // The customer may have agreed in a call or message. Staff then say how.
            if (!ACCEPTED_BY.includes(data.acceptedBy)) refuse('The customer has not accepted this quote yet. Send it to them, or say how they accepted it.');
            changes.quote = { ...(booking.quote || {}), status: 'accepted', acceptedBy: data.acceptedBy, answeredAt: Timestamp.now(), total: changes.totalPrice || booking.totalPrice };
            events.push(event('quote_accepted', 'staff', { via: data.acceptedBy }));
          }
        }
        if (booking.startDate && booking.packageId) {
          const pkg = (await tx.get(db.collection('packages').doc(booking.packageId))).data() || {};
          const problem = dateProblem(pkg, { startDate: booking.startDate, endDate: booking.endDate || booking.startDate, guests: Number(booking.guests) || 0 }, pkg.capacity ? await confirmedOn(tx, booking.packageId, ref.id) : []);
          if (problem) refuse(problem);
        }
      }
      changes.status = data.status;
      const reason = data.reason === undefined ? '' : text(data, 'reason', { max: 500, label: 'Reason', multiline: true });
      events.push(event(data.status, 'staff', reason ? { note: reason } : {}));
      if (booking.changeRequest && booking.changeRequest.status === 'open' && data.status === 'cancelled') {
        changes.changeRequest = { ...booking.changeRequest, status: booking.changeRequest.kind === 'cancel' ? 'approved' : 'closed', answeredAt: Timestamp.now() };
      }
    }
    const fields = [...Object.keys(changes), ...(note === undefined ? [] : ['adminNote'])];
    if (fields.length === 0) return { status: from };

    const stamp = { updatedAt: now(), updatedBy: actor.actorUid };
    if (Object.keys(changes).length > 0) tx.update(ref, { ...changes, ...(events.length ? { history: FieldValue.arrayUnion(...events) } : {}), ...stamp });
    if (note !== undefined) tx.set(db.collection('bookingNotes').doc(ref.id), { note, ...stamp });
    tx.set(db.collection('auditLogs').doc(), logEntry(actor, changes.status ? `booking.${changes.status}` : 'booking.update', ref.id, {
      reference: booking.reference || null, fields, ...(changes.status ? { from, to: changes.status } : {}),
    }));
    return {
      status: changes.status || from,
      ...(changes.ownerUid && changes.ownerUid !== actor.actorUid ? { notice: { uid: changes.ownerUid, title: `You now look after ${booking.reference || 'a booking'}`, link: `#bookings/${ref.id}` } } : {}),
      ...(changes.status === 'cancelled' ? { cancelled: booking.reference || ref.id, startDate: booking.startDate || null } : {}),
    };
  });
  if (notice) await notify(db, `booking_owner_${ref.id}_${Date.now()}`, notice);
  if (cancelled) await askAboutRefund(db, ref.id, cancelled, startDate);
  if (cancelled) await checkSuppliers(ref.id, `Tell suppliers the trip is cancelled: ${cancelled}`, 'Cancel each supplier request on the booking, so the supplier is free for other trips.', 'release_suppliers');
  return result;
}));

const openServices = async (bookingId) => (await db.collection('bookingServices').where('bookingId', '==', bookingId).get()).docs.filter((d) => ['requested', 'confirmed'].includes(d.data().status));
/** Suppliers were asked for a trip that has changed or will not happen. */
const checkSuppliers = async (bookingId, title, details, type) => {
  const services = await openServices(bookingId);
  if (!services.length) return;
  await crm.addTask(db, `${type}_${bookingId}_${Date.now()}`, {
    title, details, area: 'operations', type, priority: 'high', dueDate: addDays(today(), 1), relatedType: 'bookings', relatedId: bookingId,
  });
};

/** Prices the request and gives the customer a page where they can accept or decline. */
exports.sendQuote = onCall(guarded('sendQuote', async (request) => {
  const actor = requireStaff(request, 'sales');
  const data = request.data || {};
  const ref = bookingRef(data);
  const totalPrice = usd(data.totalPrice);
  const message = text(data, 'message', { max: 3000, label: 'Message', multiline: true });
  if (!isDate(data.validUntil) || data.validUntil < today()) throw new ValidationError('validUntil', 'Choose the last day the customer can accept.');

  const booking = await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (!current) throw new HttpsError('not-found', 'This booking no longer exists.');
    if (current.type !== 'quote' || current.status !== 'pending') refuse('Only a pending quote request can be quoted.');
    if (current.startDate && data.validUntil > current.startDate) throw new ValidationError('validUntil', 'The quote has to end before the trip starts.');
    const version = ((current.quote && current.quote.version) || 0) + 1;
    const quote = { total: totalPrice, message, validUntil: data.validUntil, status: 'sent', version, sentAt: Timestamp.now() };
    tx.update(ref, { quote, totalPrice, history: FieldValue.arrayUnion(event('quote_sent', 'staff', { total: totalPrice, version })), updatedAt: now(), updatedBy: actor.actorUid });
    tx.set(db.collection('auditLogs').doc(), logEntry(actor, 'booking.quote', ref.id, { reference: current.reference || null, version }));
    return { ...current, quote, totalPrice };
  });
  const link = await links.linkFor(db, 'booking', ref.id);
  const contact = booking.customer || {};
  const email = contact.email ? await sendMail(mail.quoteSent(booking, link), aboutBooking(ref.id, 'quote', `quote_${ref.id}_${booking.quote.version}`)) : 'no_address';
  await ref.update({ 'quote.email': email });
  await crm.quoteSent(db, ref.id, booking, actor.actorUid);
  return { link, email };
}));

/** The customer's private page, to paste into WhatsApp or an email. `replace` ends the old link. */
exports.tripLink = onCall(guarded('tripLink', async (request) => {
  const actor = requireStaff(request, 'sales');
  const ref = bookingRef(request.data);
  const booking = (await ref.get()).data();
  if (!booking) throw new HttpsError('not-found', 'This booking no longer exists.');
  if (request.data.replace === true) {
    const link = await links.replaceLink(db, 'booking', ref.id);
    await db.collection('auditLogs').add(logEntry(actor, 'booking.link_replaced', ref.id, { reference: booking.reference || null }));
    return { link };
  }
  return { link: await links.linkFor(db, 'booking', ref.id) };
}));

/** Changes dates, group, rooms, extras or price of an open booking. */
exports.amendBooking = onCall(guarded('amendBooking', async (request) => {
  const actor = requireStaff(request, 'sales');
  const data = request.data || {};
  const ref = bookingRef(data);
  const reason = text(data, 'reason', { min: 3, max: 500, label: 'What changed', multiline: true });

  const amended = await db.runTransaction(async (tx) => {
    const booking = (await tx.get(ref)).data();
    if (!booking) throw new HttpsError('not-found', 'This booking no longer exists.');
    if (!['pending', 'confirmed'].includes(booking.status)) refuse(`A ${booking.status} booking cannot be changed.`);
    const pkg = booking.packageId ? (await tx.get(db.collection('packages').doc(booking.packageId))).data() || {} : {};
    const isQuote = booking.type === 'quote';
    const changes = {};
    if (data.startDate !== undefined && data.startDate !== booking.startDate) {
      const start = futureDate(data, new Date());
      // Keeps the length that was agreed, even if the package has changed since.
      const days = isDate(booking.startDate) && isDate(booking.endDate) ? (Date.parse(booking.endDate) - Date.parse(booking.startDate)) / DAY_MS + 1 : pkg.durationDays;
      Object.assign(changes, range(start, endDateFor(start, days)));
    }
    if (data.guests !== undefined && data.guests !== booking.guests) {
      const max = isQuote ? 50 : maxGuestsFor(pkg);
      if (!Number.isInteger(data.guests) || data.guests < 1 || data.guests > max) throw new ValidationError('guests', `Travellers must be between 1 and ${max}.`);
      changes.guests = data.guests;
    }
    if (data.roomType !== undefined && data.roomType !== booking.roomType) changes.roomType = oneOf(data, 'roomType', ROOM_TYPES, 'Accommodation');
    const guests = changes.guests || Number(booking.guests) || 1;
    if (data.extras !== undefined || (changes.guests && (booking.extras || []).length)) {
      const names = data.extras === undefined ? booking.extras.map((e) => e.name) : extraNames(data);
      // An extra that was agreed keeps its price, even if the package dropped or repriced it.
      const extras = names.map((name) => {
        const agreed = (booking.extras || []).find((e) => e.name === name);
        const priced = agreed ? { ...agreed, totalUsd: agreed.per === 'group' ? agreed.priceUsd : agreed.priceUsd * guests } : priceExtras(pkg, [name], guests)[0];
        if (!priced) throw new ValidationError('extras', `"${name}" is not offered with this safari.`);
        return priced;
      });
      if (JSON.stringify(extras) !== JSON.stringify(booking.extras || [])) changes.extras = extras;
    }
    if (data.totalPrice !== undefined && data.totalPrice !== null) {
      const total = usd(data.totalPrice);
      if (total !== booking.totalPrice) changes.totalPrice = total;
    } else if (!isQuote && booking.pricePerPerson && (changes.guests || changes.extras)) {
      changes.totalPrice = booking.pricePerPerson * guests + extrasTotal(changes.extras || booking.extras);
    }
    if (Object.keys(changes).length === 0) refuse('Nothing was changed.');

    const next = { ...booking, ...changes };
    if (booking.status === 'confirmed' && next.startDate && (changes.startDate || changes.guests)) {
      const problem = dateProblem(pkg, { startDate: next.startDate, endDate: next.endDate, guests }, pkg.capacity ? await confirmedOn(tx, booking.packageId, ref.id) : []);
      if (problem) refuse(problem);
    }
    // An open quote described the old trip, so it can no longer be accepted.
    if (isQuote && booking.status === 'pending' && booking.quote && ['sent', 'accepted'].includes(booking.quote.status)) changes.quote = { ...booking.quote, status: 'replaced' };
    if (booking.changeRequest && booking.changeRequest.status === 'open' && booking.changeRequest.kind === 'change') changes.changeRequest = { ...booking.changeRequest, status: 'approved', answer: reason, answeredAt: Timestamp.now() };
    const fields = Object.keys(changes);
    tx.update(ref, { ...changes, history: FieldValue.arrayUnion(event('changed', 'staff', { note: reason })), updatedAt: now(), updatedBy: actor.actorUid });
    tx.set(db.collection('auditLogs').doc(), logEntry(actor, 'booking.amend', ref.id, { reference: booking.reference || null, fields }));
    return { ...next, ...changes, moved: Boolean(changes.startDate) };
  });
  const email = amended.customer && amended.customer.email ? await sendMail(mail.bookingChanged(amended, reason, await links.linkFor(db, 'booking', ref.id)), aboutBooking(ref.id, 'booking_changed')) : 'no_address';
  await crm.bookingAmended(db, ref.id, amended);
  await crm.closeBookingTasks(db, ref.id, [...(amended.changeRequest && amended.changeRequest.status === 'open' ? [] : ['trip_request']), ...(amended.moved ? ['pre_trip'] : [])]);
  // Places at lodges and activities are counted from the group size.
  for (const service of await openServices(ref.id)) await service.ref.update({ guests: Number(amended.guests) || null });
  await checkSuppliers(ref.id, `Check suppliers after a change: ${amended.reference || ref.id}`, 'The supplier requests on this booking may no longer fit the trip.', 'recheck_suppliers');
  return { totalPrice: amended.totalPrice || null, email };
}));

/** Says no to a change or cancellation the customer asked for. Saying yes is an amendment or a cancellation. */
exports.declineRequest = onCall(guarded('declineRequest', async (request) => {
  const actor = requireStaff(request, 'sales');
  const ref = bookingRef(request.data);
  const answer = text(request.data, 'answer', { min: 3, max: 1000, label: 'Answer', multiline: true });
  const booking = await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (!current || !current.changeRequest || current.changeRequest.status !== 'open') refuse('There is no open request.');
    tx.update(ref, { changeRequest: { ...current.changeRequest, status: 'declined', answer, answeredAt: Timestamp.now() }, history: FieldValue.arrayUnion(event('request_declined', 'staff', { note: answer })), updatedAt: now(), updatedBy: actor.actorUid });
    tx.set(db.collection('auditLogs').doc(), logEntry(actor, 'booking.request_declined', ref.id, { reference: current.reference || null }));
    return current;
  });
  const email = booking.customer && booking.customer.email ? await sendMail(mail.requestDeclined(booking, answer, await links.linkFor(db, 'booking', ref.id)), aboutBooking(ref.id, 'request_declined')) : 'no_address';
  await crm.closeBookingTasks(db, ref.id, ['trip_request']);
  return { email };
}));

// ---------------------------------------------------------------- The customer's trip page

const TRAVELLER = {
  name: F.text('Name', { required: true, max: 100 }),
  ageGroup: F.choice('Age', { of: ['adult', 'child'], initial: 'adult' }),
  nationality: F.text('Nationality', { max: 80 }),
  needs: F.text('Diet, health or access needs', { max: 500 }),
};
const TRAVELLERS = {
  people: F.items('Travellers', { max: 50, of: TRAVELLER }),
  emergencyName: F.text('Emergency contact', { max: 100 }),
  emergencyPhone: F.phone('Emergency phone'),
  arrival: F.text('Arrival details', { max: 500, multiline: true }),
};

/** Signed-in owners need no key. Everyone else needs the private link. */
const openTrip = async (request) => {
  const { bookingId, key } = request.data || {};
  if (request.auth && typeof bookingId === 'string' && DOC_ID_RE.test(bookingId)) {
    const own = await db.collection('bookings').doc(bookingId).get();
    if (own.exists && own.data().userId === request.auth.uid) return own.ref;
  }
  await limitOrThrow(db, request, 'trip', null, { perIp: 120 });
  return db.collection('bookings').doc(await links.requireKey(db, 'booking', { id: bookingId, key }));
};
const iso = (value) => (value && value.toMillis ? new Date(value.toMillis()).toISOString() : null);
const quoteOpen = (b) => Boolean(b.status === 'pending' && b.quote && b.quote.status === 'sent' && b.quote.validUntil >= today());
const beforeTrip = (b) => ['pending', 'confirmed'].includes(b.status) && (!b.startDate || b.startDate > today());

exports.getTrip = onCall(PUBLIC_CALL, guarded('getTrip', async (request) => {
  const ref = await openTrip(request);
  const [snap, travellers] = await db.getAll(ref, db.collection('bookingTravellers').doc(ref.id));
  const b = snap.data();
  if (!b) throw new HttpsError('not-found', links.NOT_FOUND);
  const safari = b.packageId ? (await db.collection('packages').doc(b.packageId).get()).data() : null;
  const { quote, changeRequest: asked } = b;
  // Named fields only: staff ids and internal values never leave the server.
  return {
    reference: b.reference || ref.id, title: b.packageTitle || 'Safari', slug: safari && safari.isActive !== false ? safari.slug || null : null, type: b.type || 'booking', status: b.status || 'pending',
    name: (b.customer && b.customer.name) || '', startDate: b.startDate || null, endDate: b.endDate || null, travelDates: typeof b.travelDates === 'string' ? b.travelDates : '', guests: Number(b.guests) || null,
    roomType: b.roomType || null, extras: b.extras || [], totalPrice: b.totalPrice || null, specialRequests: b.specialRequests || '',
    quote: quote ? { total: quote.total, message: quote.message || '', validUntil: quote.validUntil || null, status: quote.status, sentAt: iso(quote.sentAt) } : null,
    request: asked ? { kind: asked.kind, message: asked.message, status: asked.status, answer: asked.answer || '', startDate: asked.startDate || null, guests: asked.guests || null } : null,
    history: (b.history || [{ type: 'received', at: b.createdAt, by: 'customer' }]).map(({ type, at, by, note, total }) => ({ type, at: iso(at), by, note: note || '', total: total || null })),
    tripInfo: ['confirmed', 'completed'].includes(b.status) ? b.tripInfo || null : null,
    // Health and family details are only needed until departure, and a link can be passed on.
    travellers: travellers.exists && beforeTrip(b) ? Object.fromEntries(Object.keys(TRAVELLERS).map((k) => [k, travellers.data()[k]])) : null,
    can: { answerQuote: quoteOpen(b), editTravellers: beforeTrip(b), ask: beforeTrip(b) && !(asked && asked.status === 'open') },
  };
}));

exports.updateTrip = onCall(PUBLIC_CALL, guarded('updateTrip', async (request) => {
  const data = request.data || {};
  const ref = await openTrip(request);
  await limitOrThrow(db, request, `trip-change:${ref.id}`, null, { perIp: 30 });
  const actor = { actorUid: request.auth ? request.auth.uid : null, actorEmail: null };
  const settings = await crm.automationSettings(db);

  const outcome = await db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data();
    if (!b) throw new HttpsError('not-found', links.NOT_FOUND);
    const owner = b.ownerUid || settings.salesUid || null;
    const label = b.reference || ref.id;
    const base = { area: 'sales', assigneeUid: owner, priority: 'high', relatedType: 'bookings', relatedId: ref.id };
    const write = (changes, happened, log) => {
      tx.update(ref, { ...changes, history: FieldValue.arrayUnion(happened), updatedAt: now() });
      tx.set(db.collection('auditLogs').doc(), logEntry(actor, log, ref.id, { reference: b.reference || null, by: 'customer' }));
    };

    if (data.action === 'accept_quote' || data.action === 'decline_quote') {
      const accept = data.action === 'accept_quote';
      if (!b.quote || b.status !== 'pending' || b.quote.status !== 'sent') refuse('This quote can no longer be answered. Please contact us.');
      if (accept && !quoteOpen(b)) refuse(`This quote ended on ${b.quote.validUntil}. Please ask us for a new one.`);
      if (accept && data.total !== b.quote.total) refuse('This quote has changed. Reload the page to see the new one.');
      if (accept && data.termsAccepted !== true) throw new ValidationError('termsAccepted', 'Please accept the booking terms.');
      const note = accept ? '' : text(data, 'message', { max: 1000, label: 'Message', multiline: true });
      write({ ...(accept ? { totalPrice: b.quote.total } : {}), quote: { ...b.quote, status: accept ? 'accepted' : 'declined', acceptedBy: accept ? 'customer' : null, answeredAt: Timestamp.now() } }, event(accept ? 'quote_accepted' : 'quote_declined', 'customer', note ? { note } : {}), `booking.${accept ? 'quote_accepted' : 'quote_declined'}`);
      return { booking: b, owner, close: ['quote_follow_up', 'quote_expired'], title: accept ? `Quote accepted: ${label}` : `Quote declined: ${label}`, task: [`quote_answer_${ref.id}_${b.quote.version}`, accept
        ? { ...base, title: `Confirm accepted quote ${label}`, type: 'quote_accepted', details: 'The customer accepted. Check availability, then confirm the booking.' }
        : { ...base, title: `Quote declined: ${label}`, type: 'quote_declined', details: 'Ask what would suit the customer better, or close the request.' }] };
    }
    if (data.action === 'ask_change' || data.action === 'ask_cancel') {
      if (!beforeTrip(b)) refuse('This trip can no longer be changed online. Please contact us.');
      if (b.changeRequest && b.changeRequest.status === 'open') refuse('We are still looking at your last request.');
      const kind = data.action === 'ask_change' ? 'change' : 'cancel';
      const message = text(data, 'message', { min: kind === 'change' ? 5 : 0, max: 2000, label: 'What you would like to change', multiline: true });
      const wanted = {};
      if (kind === 'change' && data.startDate) wanted.startDate = futureDate(data, new Date());
      if (kind === 'change' && data.guests) {
        if (!Number.isInteger(data.guests) || data.guests < 1 || data.guests > 50) throw new ValidationError('guests', 'Travellers must be between 1 and 50.');
        wanted.guests = data.guests;
      }
      const number = ((b.changeRequest && b.changeRequest.number) || 0) + 1;
      write({ changeRequest: { kind, message, ...wanted, status: 'open', number, askedAt: Timestamp.now() } }, event(kind === 'change' ? 'change_asked' : 'cancel_asked', 'customer'), `booking.${kind}_asked`);
      return { booking: b, owner, title: `${kind === 'change' ? 'Change' : 'Cancellation'} requested: ${label}`, task: [`trip_request_${ref.id}_${number}`, { ...base, title: `${kind === 'change' ? 'Change' : 'Cancellation'} requested: ${label}`, type: 'trip_request', dueDate: addDays(today(), 1) }] };
    }
    if (data.action === 'save_travellers') {
      if (!beforeTrip(b)) refuse('Traveller details can no longer be changed online. Please contact us.');
      const travellers = clean(TRAVELLERS, data.travellers, true);
      if (travellers.people.length > (Number(b.guests) || 50)) throw new ValidationError('travellers', `This trip is for ${b.guests} travellers. Ask us to change the group first.`);
      tx.set(db.collection('bookingTravellers').doc(ref.id), { ...travellers, updatedAt: now() });
      tx.update(ref, { travellersAt: now() });
      return { booking: b, owner };
    }
    throw new ValidationError('action', 'This action is not known.');
  });
  if (outcome.close) await crm.closeBookingTasks(db, ref.id, outcome.close);
  if (outcome.task) {
    await crm.addTask(db, ...outcome.task);
    await sendMail(mail.customerAnswered(outcome.title), { kind: 'team_alert', relatedType: 'bookings', relatedId: ref.id });
    if (outcome.booking.customerId) await crm.addInteraction(db, null, { customerId: outcome.booking.customerId, bookingId: ref.id, channel: 'website', direction: 'in', summary: `${outcome.title}.${data.message ? ` ${String(data.message).slice(0, 1500)}` : ''}` });
  }
  return { saved: true };
}));

