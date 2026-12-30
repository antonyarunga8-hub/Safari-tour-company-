/** Turns website requests and messages into customers, leads, history and follow-up tasks. */
const { FieldValue } = require('firebase-admin/firestore');
const { phoneDigits } = require('./fields');
const { customerId } = require('./records');
const { today, addDays } = require('./dates');
const { AUTOMATION_DEFAULTS } = require('./defaults');
const { notify } = require('./notify');

const now = () => FieldValue.serverTimestamp();
const ALREADY_EXISTS = 6;
const createOnce = async (ref, data) => {
  try {
    await ref.create(data);
    return true;
  } catch (error) {
    if (error.code === ALREADY_EXISTS) return false;
    throw error;
  }
};

const automationSettings = async (db) => ({ ...AUTOMATION_DEFAULTS, ...(await db.doc('settings/automation').get()).data() });

/** Matches by email first, then by phone. Fills in gaps but never replaces what staff entered. */
const upsertCustomer = async (db, { name, email = '', phone = '', source }) => {
  const digits = phoneDigits(phone);
  const customers = db.collection('customers');
  let found = null;
  // Addresses and phones kept from merged duplicates still belong to the same person.
  const first = async (...queries) => { for (const q of queries) { const doc = (await q.limit(1).get()).docs[0]; if (doc) return doc; } return null; };
  if (email) found = await first(customers.where('email', '==', email), customers.where('otherEmails', 'array-contains', email));
  if (!found && digits) {
    const byPhone = await first(customers.where('phoneDigits', '==', digits), customers.where('otherPhones', 'array-contains', digits));
    // A shared phone with a different email is a different person.
    if (byPhone && (!email || !byPhone.data().email)) found = byPhone;
  }
  if (found) {
    const known = found.data();
    const gaps = {
      ...(!known.email && email ? { email } : {}),
      ...(!known.phone && phone ? { phone, phoneDigits: digits } : {}),
    };
    if (Object.keys(gaps).length) await found.ref.update({ ...gaps, updatedAt: now() });
    return { id: found.id, ...known, ...gaps };
  }
  const id = customerId({ email, phone });
  const data = {
    name: name || phone || email, email, phone, phoneDigits: digits, country: '', tags: [], source,
    ownerUid: null, marketingConsent: false, notes: '', createdAt: now(), updatedAt: now(), updatedBy: null,
  };
  await createOnce(customers.doc(id), data);
  return { id, ...(await customers.doc(id).get()).data() };
};

/** Every profile that was merged into this one, also through another profile. */
const mergedInto = async (db, customerId) => {
  const found = new Map();
  const queue = [customerId];
  while (queue.length) {
    for (const doc of (await db.collection('customerMerges').where('keepId', '==', queue.shift()).get()).docs) {
      if (found.has(doc.id)) continue;
      found.set(doc.id, doc);
      queue.push(doc.id);
    }
  }
  return [...found.values()];
};

const addInteraction = (db, id, data) => createOnce(id ? db.collection('interactions').doc(id) : db.collection('interactions').doc(), {
  leadId: null, conversationId: null, bookingId: null, by: null, ...data, createdAt: now(),
});

/** The id names the reason, so a rule that runs twice adds one task. */
const addTask = async (db, id, data) => {
  const created = await createOnce(db.collection('tasks').doc(id), {
    title: '', details: '', priority: 'normal', status: 'open', dueDate: today(), assigneeUid: null,
    relatedType: null, relatedId: null, completedAt: null, origin: 'automation', ...data,
    createdAt: now(), updatedAt: now(), updatedBy: null,
  });
  if (created) await notify(db, `task_${id}`, { uid: data.assigneeUid || null, area: data.area, title: data.title, link: `#tasks/${encodeURIComponent(id)}` });
  return created;
};

const newLead = (customer, data) => ({
  customerId: customer.id, customerName: customer.name, stage: 'new', valueUsd: null, packageId: null, travelDate: null, guests: null,
  nextFollowUp: null, lostReason: '', notes: '', inquiryId: null, bookingId: null, campaign: null, channel: null, closedAt: null,
  stageChangedAt: now(), createdAt: now(), updatedAt: now(), updatedBy: null, ...data,
});
const openLeadOf = async (db, id) => (await db.collection('leads').where('customerId', '==', id).get()).docs
  .find((d) => !['won', 'lost'].includes(d.data().stage));

/** `quiet` brings in old records without creating follow-up work. */
const intakeInquiry = async (db, inquiryId, inquiry, { quiet = false } = {}) => {
  if (!inquiry.email && !inquiry.phone) return null;
  const settings = await automationSettings(db);
  const { campaign = null, source: channel = null } = inquiry.attribution || {};
  const customer = await upsertCustomer(db, { ...inquiry, source: 'website_inquiry' });
  const leadId = `inquiry_${inquiryId}`;
  const ownerUid = customer.ownerUid || settings.salesUid || null;
  const answered = ['responded', 'closed'].includes(inquiry.status);
  await createOnce(db.collection('leads').doc(leadId), newLead(customer, {
    title: { booking: 'Booking question', custom: 'Custom safari', support: 'Support request' }[inquiry.subject] || 'Website message',
    source: 'website_inquiry', inquiryId, ownerUid, campaign, channel, stage: answered ? 'contacted' : 'new',
  }));
  await addInteraction(db, `inquiry_${inquiryId}`, {
    customerId: customer.id, leadId, channel: 'website', direction: 'in', summary: String(inquiry.message || '').slice(0, 2000),
  });
  if (!quiet) {
    await addTask(db, `reply_inquiry_${inquiryId}`, {
      title: 'Reply to a website message', area: 'sales', type: 'first_reply', assigneeUid: ownerUid, priority: 'high',
      dueDate: addDays(today(), settings.firstReplyDays), relatedType: 'leads', relatedId: leadId,
    });
  }
  return customer.id;
};

const stageFor = (booking) => ({ confirmed: 'won', completed: 'won', cancelled: 'lost' }[booking.status]);

const intakeBooking = async (db, bookingId, booking, { quiet = false } = {}) => {
  const contact = booking.customer || {};
  if (!contact.email && !contact.phone) return null;
  const settings = await automationSettings(db);
  const customer = await upsertCustomer(db, { ...contact, email: String(contact.email || '').toLowerCase(), source: 'website_booking' });
  const ownerUid = customer.ownerUid || settings.salesUid || null;
  // The booking keeps the link, so one customer's trips stay together even after a merge.
  const ref = db.collection('bookings').doc(bookingId);
  const current = (await ref.get()).data();
  if (current && (!current.customerId || (!current.ownerUid && ownerUid))) await ref.update({ customerId: current.customerId || customer.id, ownerUid: current.ownerUid || ownerUid });
  const facts = {
    bookingId, packageId: booking.packageId || null, valueUsd: Number(booking.totalPrice) || null,
    travelDate: booking.startDate || null, guests: Number(booking.guests) || null,
  };
  const linked = (await db.collection('leads').where('bookingId', '==', bookingId).limit(1).get()).docs[0];
  let leadId = linked && linked.id;
  if (!leadId) {
    const open = await openLeadOf(db, customer.id);
    if (open && !open.data().bookingId && !stageFor(booking)) {
      leadId = open.id;
      await open.ref.update({ ...facts, updatedAt: now() });
    } else {
      leadId = `booking_${bookingId}`;
      const stage = stageFor(booking) || 'new';
      await createOnce(db.collection('leads').doc(leadId), newLead(customer, {
        ...facts, title: booking.packageTitle || 'Safari request', source: 'website_booking', ownerUid, stage,
        lostReason: stage === 'lost' ? 'Booking cancelled' : '', closedAt: stage === 'new' ? null : now(),
        campaign: (booking.attribution && booking.attribution.campaign) || null, channel: (booking.attribution && booking.attribution.source) || null,
      }));
    }
  }
  await addInteraction(db, `booking_${bookingId}`, {
    customerId: customer.id, leadId, bookingId, channel: 'website', direction: 'in',
    summary: `${booking.type === 'quote' ? 'Asked for a quote' : 'Requested a booking'}: ${booking.packageTitle || 'safari'}, reference ${booking.reference || bookingId}.`,
  });
  if (!quiet && (booking.status || 'pending') === 'pending') {
    await addTask(db, `answer_booking_${bookingId}`, {
      title: `${booking.type === 'quote' ? 'Price quote' : 'Check availability for'} ${booking.reference || bookingId}`,
      area: 'sales', type: 'first_reply', assigneeUid: ownerUid, priority: 'high',
      dueDate: addDays(today(), settings.firstReplyDays), relatedType: 'bookings', relatedId: bookingId,
    });
  }
  return customer.id;
};

/** The request is answered: move the lead on, keep it in the history, close the first-reply task. */
const quoteSent = async (db, bookingId, booking, by) => {
  const lead = (await db.collection('leads').where('bookingId', '==', bookingId).limit(1).get()).docs[0];
  if (lead && !['won', 'lost'].includes(lead.data().stage)) {
    await lead.ref.update({ stage: 'proposal', valueUsd: booking.totalPrice, updatedAt: now(), ...(lead.data().stage === 'proposal' ? {} : { stageChangedAt: now() }) });
  }
  if (booking.customerId) {
    await addInteraction(db, null, {
      customerId: booking.customerId, leadId: lead ? lead.id : null, bookingId, channel: 'website', direction: 'out', by,
      summary: `Quote ${booking.quote.version} for ${booking.reference || bookingId}: USD ${booking.totalPrice.toLocaleString('en-US')}, open until ${booking.quote.validUntil}.`,
    });
  }
  await closeBookingTasks(db, bookingId, ['first_reply', ...QUOTE_TASKS]);
};

const QUOTE_TASKS = ['quote_follow_up', 'quote_expired', 'quote_accepted', 'quote_declined'];
/** Closes the automatic tasks of these kinds for one booking. Tasks that staff wrote themselves have no kind. */
const closeBookingTasks = async (db, bookingId, types) => {
  const tasks = (await db.collection('tasks').where('relatedId', '==', bookingId).get()).docs
    .filter((d) => d.data().relatedType === 'bookings' && types.includes(d.data().type) && ['open', 'in_progress'].includes(d.data().status));
  await Promise.all(tasks.map((d) => d.ref.update({ status: 'done', completedAt: now(), updatedAt: now() })));
};
/** An amended booking changes what its lead is worth and when it travels. */
const bookingAmended = async (db, bookingId, booking) => {
  const lead = (await db.collection('leads').where('bookingId', '==', bookingId).limit(1).get()).docs[0];
  if (lead) await lead.ref.update({ valueUsd: Number(booking.totalPrice) || null, travelDate: booking.startDate || null, guests: Number(booking.guests) || null, updatedAt: now() });
};
/** Moves the lead with the booking and closes work the decision has settled. */
const followBookingStatus = async (db, bookingId, booking) => {
  const stage = stageFor(booking);
  if (!stage) return;
  const lead = (await db.collection('leads').where('bookingId', '==', bookingId).limit(1).get()).docs[0];
  if (lead && lead.data().stage !== stage) {
    await lead.ref.update({
      stage, stageChangedAt: now(), closedAt: now(), updatedAt: now(), nextFollowUp: null,
      ...(Number(booking.totalPrice) ? { valueUsd: Number(booking.totalPrice) } : {}),
      ...(stage === 'lost' ? { lostReason: 'Booking cancelled' } : {}),
    });
  }
  await closeBookingTasks(db, bookingId, ['first_reply', ...QUOTE_TASKS,
    ...(booking.changeRequest && booking.changeRequest.status === 'open' ? [] : ['trip_request']),
    ...(booking.status === 'confirmed' ? [] : ['pre_trip', 'trip_ended', 'recheck_suppliers'])]);
};

const closeTask = async (db, id) => {
  const ref = db.collection('tasks').doc(id);
  const task = (await ref.get()).data();
  if (task && ['open', 'in_progress'].includes(task.status)) await ref.update({ status: 'done', completedAt: now(), updatedAt: now() });
};

module.exports = {
  automationSettings, mergedInto, closeBookingTasks, bookingAmended, upsertCustomer, addInteraction, addTask, closeTask, newLead, openLeadOf, quoteSent, intakeInquiry, intakeBooking, followBookingStatus,
};
