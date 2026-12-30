/**
 * WhatsApp Cloud API. Does nothing until the owner's Meta credentials are configured;
 * until then staff send from the WhatsApp app and record what they sent.
 */
const crypto = require('crypto');
const logger = require('firebase-functions/logger');

const setting = (name) => process.env[name] || '';
const canSend = () => Boolean(setting('WHATSAPP_ACCESS_TOKEN') && setting('WHATSAPP_PHONE_NUMBER_ID'));
const canReceive = () => Boolean(setting('WHATSAPP_APP_SECRET') && setting('WHATSAPP_VERIFY_TOKEN'));

/** Meta accepts free text only within 24 hours of the customer's last message. */
const WINDOW_MS = 24 * 60 * 60 * 1000;
const windowOpen = (lastInboundMs, now = Date.now()) => Boolean(lastInboundMs) && now - lastInboundMs < WINDOW_MS;

/**
 * Meta's error codes. "temporary": Meta refused it for now, so it was not sent and may be tried again.
 * The others will fail again until somebody changes something.
 */
const TEMPORARY = [2, 4, 80007, 130429, 131000, 131016, 131056, 133004];
const REASONS = {
  190: 'The WhatsApp access token has expired or was withdrawn. An administrator has to replace it.',
  130403: 'This person has blocked our number.', 131026: 'This number cannot receive WhatsApp messages.', 131031: 'Meta has restricted our WhatsApp account.',
  131047: 'More than 24 hours have passed since the customer last wrote. Use an approved template.', 131048: 'Meta limits our number at the moment because messages were reported.',
  131049: 'Meta held this message back to limit marketing messages.', 131050: 'This person does not want marketing messages.',
  132000: 'The template needs a different number of values.', 132001: 'Meta does not know this template in this language, or has not approved it.',
  132015: 'Meta has paused this template.', 132016: 'Meta has switched this template off.',
};
const reasonFor = (code) => REASONS[code] || (code ? `WhatsApp gave error ${code}.` : 'WhatsApp gave no reason.');

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/**
 * Returns { ok, messageId } or { ok: false, code, outcome }. "ok" means Meta accepted it, not that it was delivered.
 * outcome "refused" and "temporary": it was not sent. "unknown": no clear answer, so it may have been sent.
 */
const post = async (to, content, request) => {
  const version = setting('WHATSAPP_API_VERSION') || 'v27.0';
  try {
    const response = await request(`https://graph.facebook.com/${version}/${setting('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${setting('WHATSAPP_ACCESS_TOKEN')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...content }),
      signal: AbortSignal.timeout(15000),
    });
    const answer = await response.json().catch(() => ({}));
    const messageId = answer.messages && answer.messages[0] && answer.messages[0].id;
    if (response.ok && messageId) return { ok: true, messageId };
    const code = answer.error && answer.error.code;
    logger.error('WhatsApp did not accept a message', { status: response.status, code });
    if (response.status === 429 || TEMPORARY.includes(code)) return { ok: false, code: code || 429, outcome: 'temporary' };
    return { ok: false, code: code || response.status, outcome: code || (response.status >= 400 && response.status < 500) ? 'refused' : 'unknown' };
  } catch (error) {
    logger.error('WhatsApp could not be reached', { name: error.name });
    return { ok: false, code: 'unreachable', outcome: 'unknown' };
  }
};
/** Two quick repeats, and only when Meta said clearly that the message was not sent. */
const send = async (to, content, request = fetch, waits = [500, 2000]) => {
  let answer = await post(to, content, request);
  for (const wait of waits) {
    if (answer.ok || answer.outcome !== 'temporary') break;
    await pause(wait);
    answer = await post(to, content, request);
  }
  return answer;
};
const sendText = (to, body, request, waits) => send(to, { type: 'text', text: { preview_url: false, body } }, request, waits);
/** Outside the 24 hours Meta accepts only a template it has approved, with its values in order. */
const sendTemplate = (to, { name, language, values }, request, waits) => send(to, {
  type: 'template',
  template: { name, language: { code: language }, ...(values.length ? { components: [{ type: 'body', parameters: values.map((text) => ({ type: 'text', text })) }] } : {}) },
}, request, waits);

/** Reads our own number's settings. Sends nothing. */
const checkAccount = async (request = fetch) => {
  const version = setting('WHATSAPP_API_VERSION') || 'v27.0';
  try {
    const response = await request(`https://graph.facebook.com/${version}/${setting('WHATSAPP_PHONE_NUMBER_ID')}?fields=verified_name,quality_rating`, {
      headers: { authorization: `Bearer ${setting('WHATSAPP_ACCESS_TOKEN')}` }, signal: AbortSignal.timeout(15000),
    });
    const answer = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, detail: `Meta knows this number as "${String(answer.verified_name || 'no name').slice(0, 100)}", quality ${String(answer.quality_rating || 'not rated').slice(0, 30).toLowerCase()}.` };
    return { ok: false, detail: reasonFor((answer.error && answer.error.code) || response.status) };
  } catch {
    return { ok: false, detail: 'Meta could not be reached.' };
  }
};

const same = (a, b) => {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const validSignature = (rawBody, header) => canReceive() && Boolean(rawBody) && typeof header === 'string'
  && same(header, `sha256=${crypto.createHmac('sha256', setting('WHATSAPP_APP_SECRET')).update(rawBody).digest('hex')}`);
const validChallenge = (query) => canReceive() && query['hub.mode'] === 'subscribe' && same(query['hub.verify_token'] || '', setting('WHATSAPP_VERIFY_TOKEN'));

/** Flattens a webhook call into messages and delivery updates for our own number. */
const parseEvents = (payload) => {
  const messages = [];
  const statuses = [];
  for (const entry of (payload && payload.entry) || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      if (change.field !== 'messages') continue;
      const ours = setting('WHATSAPP_PHONE_NUMBER_ID');
      if (ours && value.metadata && value.metadata.phone_number_id !== ours) continue;
      for (const m of value.messages || []) {
        const contact = (value.contacts || []).find((c) => c.wa_id === m.from);
        messages.push({
          id: String(m.id), from: String(m.from), name: String((contact && contact.profile && contact.profile.name) || '').slice(0, 100),
          sentMs: Number(m.timestamp) * 1000 || Date.now(),
          body: m.type === 'text' ? String((m.text && m.text.body) || '').slice(0, 4096)
            : `[${String(m.type || 'unknown').slice(0, 30)} message: open WhatsApp to see it]`,
        });
      }
      for (const s of value.statuses || []) {
        const error = (s.errors || [])[0];
        // "played" is a voice message that was listened to, which for us is read.
        statuses.push({ id: String(s.id), status: s.status === 'played' ? 'read' : String(s.status), atMs: Number(s.timestamp) * 1000 || Date.now(), ...(error ? { code: Number(error.code) || null } : {}) });
      }
    }
  }
  return { messages, statuses };
};

module.exports = { canSend, canReceive, windowOpen, sendText, sendTemplate, checkAccount, reasonFor, validSignature, validChallenge, parseEvents };
