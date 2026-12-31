/** Customer care: one conversation per phone number, sending through WhatsApp, and Meta's webhook. */
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const { ValidationError, DOC_ID_RE, text } = require('./lib/validation');
const { phoneDigits } = require('./lib/fields');
const { guarded, requireStaff } = require('./lib/access');
const { hash } = require('./lib/booking');
const audit = require('./lib/audit');
const crm = require('./lib/crm');
const whatsapp = require('./lib/whatsapp');
const { recordHealth } = require('./lib/health');

const db = admin.firestore();
const now = () => FieldValue.serverTimestamp();
const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const idOf = (data, field, label) => {
  if (!data || typeof data[field] !== 'string' || !DOC_ID_RE.test(data[field])) throw new ValidationError(field, `${label} is required.`);
  return data[field];
};

/** How far a message we sent has come. Reports arrive late, twice and out of order, so it only moves forward. */
const DELIVERY_ORDER = ['accepted', 'sent', 'delivered', 'read'];
const UNSENT = ['sending', 'retry', 'failed', 'unknown'];
const statusOf = (waMessageId) => db.collection('whatsappStatuses').doc(hash(waMessageId));
/** What a report from Meta changes, or null when it is old news. */
const changesFrom = ({ status, atMs, code }, current) => {
  if (status === 'failed') return ['delivered', 'read', 'failed'].includes(current) ? null : { delivery: 'failed', failure: whatsapp.reasonFor(code), failureCode: code || null };
  if (current === 'failed' || DELIVERY_ORDER.indexOf(status) <= DELIVERY_ORDER.indexOf(current)) return null;
  return { delivery: status, [`${status}At`]: Timestamp.fromMillis(atMs) };
};

/** One conversation per phone number. `from`: the number a message really came from. */
const conversationFor = async (customer, from = null) => {
  const digits = from || phoneDigits(customer.phone);
  if (!digits) refuse('Add a phone number to this customer first.');
  const ref = db.collection('conversations').doc(`wa_${digits}`);
  const settings = await crm.automationSettings(db);
  await ref.create({
    channel: 'whatsapp', phoneDigits: digits, customerId: customer.id, customerName: customer.name, subject: '', status: 'waiting_customer',
    assigneeUid: customer.ownerUid || settings.salesUid || null, followUpDate: null, lastInboundAt: null, lastMessageAt: now(), lastMessage: '', createdAt: now(), updatedAt: now(), updatedBy: null,
  }).catch((error) => { if (error.code !== 6) throw error; });
  if ((await ref.get()).data().customerId !== customer.id) refuse('This phone number already has a conversation with another customer. Record the message there, or ask a manager to merge the two profiles if they are the same person.');
  return ref;
};
/** Who a WhatsApp number belongs to: the customer it already has a conversation with, or a match by phone. */
const customerForNumber = async (digits, name) => {
  const conversation = (await db.collection('conversations').doc(`wa_${digits}`).get()).data();
  const known = conversation && await db.collection('customers').doc(conversation.customerId).get();
  if (known && known.exists) return { id: known.id, ...known.data() };
  return crm.upsertCustomer(db, { name, phone: `+${digits}`, source: 'whatsapp' });
};

/** Adds one message and moves the conversation, history and lead with it. Returns false for a repeat.
 * A message we are sending is saved first as "sending", so an accepted one replaces that line. */
const addMessage = async (ref, messageId, { direction, body, delivery, by = null, sentMs = Date.now(), waMessageId = null, template = null }) => {
  let failure = null;
  const added = await db.runTransaction(async (tx) => {
    const messageRef = messageId ? ref.collection('messages').doc(messageId) : ref.collection('messages').doc();
    const statusRef = waMessageId ? statusOf(waMessageId) : null;
    const [message, conversation, early] = await tx.getAll(messageRef, ref, ...(statusRef ? [statusRef] : []));
    if (message.exists && !(delivery === 'accepted' && UNSENT.includes(message.data().delivery))) return null;
    const sentAt = Timestamp.fromMillis(sentMs);
    const { customerId, lastInboundAt } = conversation.data();
    if (direction === 'internal') {
      // A note for colleagues: the customer still waits for the same reply as before.
      tx.set(messageRef, { direction, body, delivery, by, waMessageId: null, sentAt, createdAt: now() });
      tx.update(ref, { updatedAt: now(), updatedBy: by });
      return customerId;
    }
    // Meta's report can overtake its own answer to us. It waited in whatsappStatuses for this line.
    const earlyNews = (early && early.exists && changesFrom(early.data(), delivery)) || {};
    failure = earlyNews.failure || null;
    const inboundMs = direction === 'in' ? Math.max(sentMs, lastInboundAt ? lastInboundAt.toMillis() : 0) : 0;
    tx.set(messageRef, {
      direction, body, delivery, by, waMessageId, sentAt, createdAt: message.exists ? message.data().createdAt : now(), ...(template ? { template } : {}),
      ...(message.exists ? { attempts: message.data().attempts } : {}), ...earlyNews,
    });
    if (early && early.exists) tx.delete(statusRef);
    tx.update(ref, {
      status: direction === 'in' ? 'waiting_staff' : 'waiting_customer', lastMessage: body.slice(0, 140), lastMessageAt: sentAt,
      ...(inboundMs ? { lastInboundAt: Timestamp.fromMillis(inboundMs) } : {}), updatedAt: now(), ...(by ? { updatedBy: by } : {}),
    });
    const customerRef = db.collection('customers').doc(customerId);
    tx.set(db.collection('interactions').doc(), { customerId, leadId: null, bookingId: null, conversationId: ref.id, channel: 'whatsapp', direction, summary: body.slice(0, 2000), by, createdAt: now() });
    tx.set(customerRef, { lastContactAt: now() }, { merge: true });
    return customerId;
  });
  if (!added || direction === 'internal') return Boolean(added);
  if (failure) await sendingFailed(ref, messageId, failure);
  const lead = await crm.openLeadOf(db, added);
  if (direction === 'out' && lead && lead.data().stage === 'new') {
    await lead.ref.update({ stage: 'contacted', stageChangedAt: now(), updatedAt: now() });
    if (lead.id.startsWith('inquiry_')) await crm.closeTask(db, `reply_${lead.id}`);
  }
  return true;
};

/** The customer still waits, so the conversation goes back to the list of people to answer. */
const sendingFailed = async (ref, messageId, message) => {
  await ref.update({ status: 'waiting_staff', updatedAt: now() });
  const { assigneeUid } = (await ref.get()).data();
  await crm.addTask(db, `whatsapp_failed_${messageId}`, {
    title: 'A WhatsApp message did not arrive', details: `${message}\nContact the customer another way, or try again in the conversation.`, area: 'sales', type: 'whatsapp_failed', priority: 'high',
    assigneeUid: assigneeUid || null, relatedType: 'conversations', relatedId: ref.id,
  });
};

const STUCK_MS = 10 * 60000;
/** Attempts by the hourly job after the first one. A free reply also ends with its 24 hours. */
const MAX_ATTEMPTS = 4;
/**
 * Sends one message that is saved as "sending". A clear refusal is "failed", a temporary one "retry".
 * Without a clear answer it is "unknown" and never repeated by the system: the customer may have it already.
 */
const transmit = async (ref, messageId, { to, body, template, by, attempts }) => {
  const answer = template ? await whatsapp.sendTemplate(to, template) : await whatsapp.sendText(to, body);
  await recordHealth('whatsapp', answer.ok ? 'sent' : 'failed');
  if (answer.ok) {
    await addMessage(ref, messageId, { direction: 'out', body, delivery: 'accepted', by, waMessageId: answer.messageId, template });
    return { delivery: 'accepted' };
  }
  const delivery = answer.outcome === 'unknown' ? 'unknown' : answer.outcome === 'temporary' && attempts <= MAX_ATTEMPTS ? 'retry' : 'failed';
  const failure = delivery === 'unknown' ? 'WhatsApp gave no clear answer. The customer may have received it.' : whatsapp.reasonFor(answer.code);
  await ref.collection('messages').doc(messageId).update({ delivery, failure, failureCode: typeof answer.code === 'number' ? answer.code : null, triedAt: now() });
  return { delivery, failure };
};

/** Saves the message before it is sent, so nothing that reached a customer can be missing here. */
const claimMessage = (ref, messageId, content) => db.runTransaction(async (tx) => {
  const messageRef = ref.collection('messages').doc(messageId);
  const known = (await tx.get(messageRef)).data();
  // The same request again after a clear refusal is a new attempt. Anything else was already done.
  const refused = known && known.delivery === 'failed' && !known.waMessageId;
  if (known && !refused) {
    // A lost answer can make staff change the text and press Send again. That is a new message, not a repeated one.
    const words = (m) => JSON.stringify([m.body, m.template ? [m.template.name, m.template.language] : null]);
    if (words(known) !== words(content)) refuse('Your earlier message was already handled. Look at the conversation, then write this one again.');
    return { repeat: known.delivery };
  }
  const attempts = refused ? known.attempts + 1 : 1;
  tx.set(messageRef, { direction: 'out', ...content, delivery: 'sending', attempts, waMessageId: null, sentAt: Timestamp.now(), triedAt: now(), createdAt: now() });
  return { attempts };
});
/** Takes a waiting or failed message for one more attempt. Two callers cannot both get it. */
const claimAgain = (messageRef, allowed) => db.runTransaction(async (tx) => {
  const message = (await tx.get(messageRef)).data();
  if (!message || !allowed.includes(message.delivery)) return null;
  const attempts = (message.attempts || 1) + 1;
  tx.update(messageRef, { delivery: 'sending', attempts, triedAt: now() });
  return { ...message, attempts };
});

/** {name} and the other words in brackets, in the order Meta numbers them. */
const wordsIn = (body) => [...new Set((body.match(/\{[^{}]+\}/g) || []).map((w) => w.slice(1, -1)))];
const fillTemplate = async (id, values, customer) => {
  const template = (await db.collection('messageTemplates').doc(id).get()).data();
  if (!template || template.channel !== 'whatsapp' || !template.isActive || !template.approved) refuse('This template is not approved for use.');
  if (!template.metaApproved || !template.metaName || !template.metaLanguage) refuse('Meta has not approved this template yet. Use the WhatsApp app instead.');
  const given = { name: String(customer.name || '').split(' ')[0], ...(values && typeof values === 'object' && !Array.isArray(values) ? values : {}) };
  const words = wordsIn(template.body).map((word) => {
    const value = Object.prototype.hasOwnProperty.call(given, word) ? String(given[word]).replace(/\s+/g, ' ').trim() : '';
    if (!value || value.length > 300) throw new ValidationError('values', `Fill in "${word}" with up to 300 characters.`);
    return [word, value];
  });
  const filled = Object.fromEntries(words);
  return {
    // One pass, so a value that looks like a placeholder stays as it was typed.
    body: template.body.replace(/\{([^{}]+)\}/g, (_, word) => filled[word]),
    template: { id, name: template.metaName, language: template.metaLanguage, values: words.map(([, value]) => value) },
  };
};

const DELIVERY_TEXT = { retry: 'WhatsApp is busy. The message is saved and will be sent again within the hour.', unknown: 'WhatsApp gave no clear answer. Look in WhatsApp before you send it again.' };
/**
 * mode "record":   staff used the WhatsApp app themselves and note what was said.
 * mode "note":     a remark for colleagues, never sent to the customer.
 * mode "send":     the server sends through the WhatsApp Cloud API. Refused when it is not connected.
 * mode "template": the same, with a template that Meta has approved. Also possible after the 24 hours.
 * mode "again":    one more attempt for a message that failed.
 * `requestId` makes a repeated click or a lost connection harmless: the same one is sent once.
 */
exports.careMessage = onCall(guarded('careMessage', async (request) => {
  const actor = requireStaff(request, 'sales');
  const data = request.data || {};
  if (!['record', 'send', 'note', 'template', 'again'].includes(data.mode)) throw new ValidationError('mode', 'Choose how the message was sent.');
  const sending = ['send', 'template', 'again'].includes(data.mode);
  const customerSnap = await db.collection('customers').doc(idOf(data, 'customerId', 'Customer')).get();
  if (!customerSnap.exists) throw new HttpsError('not-found', 'This customer no longer exists.');
  const customer = { id: customerSnap.id, ...customerSnap.data() };
  const written = ['template', 'again'].includes(data.mode) ? null : text(data, 'body', { min: 1, max: 4096, label: 'Message', multiline: true });
  if (data.mode === 'record' && !['in', 'out'].includes(data.direction)) throw new ValidationError('direction', 'Say who sent the message.');
  if (data.requestId !== undefined && (typeof data.requestId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(data.requestId))) throw new ValidationError('requestId', 'The request is not valid.');
  if (sending && !whatsapp.canSend()) refuse('WhatsApp sending is not connected. Send it from the WhatsApp app, then record it here.');
  const content = data.mode === 'template' ? await fillTemplate(idOf(data, 'templateId', 'Template'), data.values, customer) : { body: written, template: null };

  // A customer can write from a second number. The answer goes to the conversation staff have open.
  const open = data.conversationId ? (await db.collection('conversations').doc(idOf(data, 'conversationId', 'Conversation')).get()).data() : null;
  if (data.conversationId && (!open || open.customerId !== customer.id)) throw new ValidationError('conversationId', 'This conversation belongs to another customer.');
  const ref = await conversationFor(customer, open && open.phoneDigits);
  if (data.mode === 'note') {
    await addMessage(ref, null, { direction: 'internal', body: written, delivery: 'note', by: actor.actorUid });
    return { conversationId: ref.id, delivery: 'note' };
  }
  if (data.mode === 'record') {
    await addMessage(ref, null, { direction: data.direction, body: written, delivery: 'recorded', by: actor.actorUid });
    return { conversationId: ref.id, delivery: 'recorded' };
  }

  const conversation = (await ref.get()).data();
  const windowOpen = whatsapp.windowOpen(conversation.lastInboundAt && conversation.lastInboundAt.toMillis());
  const closed = 'WhatsApp only allows a free reply within 24 hours of the customer\'s last message. Use an approved template or the WhatsApp app instead.';
  let messageId;
  let message;
  if (data.mode === 'again') {
    messageId = idOf(data, 'messageId', 'Message');
    const messageRef = ref.collection('messages').doc(messageId);
    const known = (await messageRef.get()).data();
    if (known && !known.template && !windowOpen) refuse(closed);
    // Staff have looked in WhatsApp, so an unclear one may go again on their word. One Meta accepted earlier is a new message.
    message = known && known.direction === 'out' && !known.waMessageId && await claimAgain(messageRef, ['failed', 'retry', 'unknown']);
    if (!message) refuse('This message is not waiting to be sent again. Write a new one.');
  } else {
    if (data.mode === 'send' && !windowOpen) refuse(closed);
    messageId = hash(`${ref.id}:${data.requestId || `${Date.now()}${Math.random()}`}`).slice(0, 40);
    const claim = await claimMessage(ref, messageId, { ...content, by: actor.actorUid });
    if (claim.repeat) return { conversationId: ref.id, delivery: claim.repeat, repeated: true, ...(DELIVERY_TEXT[claim.repeat] ? { notice: DELIVERY_TEXT[claim.repeat] } : {}) };
    message = { ...content, attempts: claim.attempts };
  }
  const result = await transmit(ref, messageId, { to: conversation.phoneDigits, body: message.body, template: message.template, by: actor.actorUid, attempts: message.attempts });
  await db.collection('auditLogs').add(audit.entry({
    actorUid: actor.actorUid, actorEmail: actor.actorEmail, action: 'whatsapp.send', target: `conversations/${ref.id}`, details: { result: result.delivery, ...(message.template ? { template: message.template.name } : {}) },
  }));
  if (result.delivery === 'failed') throw new HttpsError('unavailable', `WhatsApp did not accept the message. Nothing was sent. ${result.failure}`);
  return { conversationId: ref.id, delivery: result.delivery, ...(DELIVERY_TEXT[result.delivery] ? { notice: DELIVERY_TEXT[result.delivery] } : {}) };
}));

/** Every hour: messages Meta was too busy for, and ones whose sender stopped halfway. */
const retryMessages = async (database, nowMs = Date.now()) => {
  const early = await db.collection('whatsappStatuses').where('createdAt', '<', Timestamp.fromMillis(nowMs - 8 * 86400000)).limit(300).get();
  await Promise.all(early.docs.map((d) => d.ref.delete()));
  const count = { accepted: 0, retry: 0, failed: 0, unknown: 0 };
  const started = Date.now();
  for (const doc of (await db.collectionGroup('messages').where('delivery', 'in', ['retry', 'sending']).limit(200).get()).docs) {
    if (Date.now() - started > 90000) break;
    const ref = doc.ref.parent.parent;
    const { delivery, triedAt, by } = doc.data();
    if (delivery === 'sending') {
      if (triedAt && nowMs - triedAt.toMillis() > STUCK_MS) {
        await doc.ref.update({ delivery: 'unknown', failure: 'Sending was interrupted. The customer may have received it.' });
        await sendingFailed(ref, doc.id, 'It is not clear whether the message was sent. Look in WhatsApp first.');
        count.unknown++;
      }
      continue;
    }
    if (!whatsapp.canSend()) continue;
    const message = await claimAgain(doc.ref, ['retry']);
    if (!message) continue;
    const conversation = (await ref.get()).data();
    let result;
    if (!message.template && !whatsapp.windowOpen(conversation.lastInboundAt && conversation.lastInboundAt.toMillis(), nowMs)) {
      result = { delivery: 'failed', failure: whatsapp.reasonFor(131047) };
      await doc.ref.update({ ...result, failureCode: 131047 });
    } else result = await transmit(ref, doc.id, { to: conversation.phoneDigits, body: message.body, template: message.template, by, attempts: message.attempts });
    count[result.delivery]++;
    if (['failed', 'unknown'].includes(result.delivery)) await sendingFailed(ref, doc.id, result.failure);
  }
  return count;
};
exports.retryMessages = retryMessages;

const findSent = async (waMessageId) => (await db.collectionGroup('messages').where('waMessageId', '==', waMessageId).limit(1).get()).docs[0];
const applyStatus = async (report) => {
  let doc = await findSent(report.id);
  if (!doc) {
    // Our own line about this message may not be written yet. It is looked for again after the report is safe.
    await statusOf(report.id).set({ status: report.status, atMs: report.atMs, code: report.code || null, createdAt: now() });
    doc = await findSent(report.id);
    if (!doc) return;
    await statusOf(report.id).delete();
  }
  const failed = await db.runTransaction(async (tx) => {
    const message = (await tx.get(doc.ref)).data();
    const changes = message && changesFrom(report, message.delivery);
    if (!changes) return null;
    tx.update(doc.ref, changes);
    return changes.delivery === 'failed' ? changes.failure : null;
  });
  if (failed) await sendingFailed(doc.ref.parent.parent, doc.id, failed);
};

exports.whatsappWebhook = onRequest(async (req, res) => {
  if (!whatsapp.canReceive()) return res.status(503).send('Not configured');
  if (req.method === 'GET') return whatsapp.validChallenge(req.query) ? res.status(200).type('text/plain').send(String(req.query['hub.challenge'])) : res.status(403).send('Forbidden');
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');
  if (!whatsapp.validSignature(req.rawBody, req.get('x-hub-signature-256'))) return res.status(403).send('Forbidden');
  try {
    const { messages, statuses } = whatsapp.parseEvents(req.body);
    for (const m of messages) {
      const from = phoneDigits(m.from);
      const customer = await customerForNumber(from, m.name);
      const ref = await conversationFor(customer, from);
      const isNew = await addMessage(ref, hash(m.id).slice(0, 40), { direction: 'in', body: m.body, delivery: 'received', sentMs: m.sentMs, waMessageId: m.id });
      if (isNew && !(await crm.openLeadOf(db, customer.id))) {
        await db.collection('leads').doc(`wa_${hash(m.id).slice(0, 30)}`).set(crm.newLead(customer, { title: 'WhatsApp message', source: 'whatsapp', ownerUid: customer.ownerUid || null }));
      }
    }
    for (const s of statuses) await applyStatus(s);
    if (messages.length || statuses.length) await recordHealth('whatsappReceive', 'received');
    return res.status(200).send('OK');
  } catch (error) {
    // A 500 makes Meta deliver the event again; repeats are recognised by message id.
    logger.error('WhatsApp webhook failed', error);
    return res.status(500).send('Error');
  }
});
