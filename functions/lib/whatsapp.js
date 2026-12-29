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

/** Returns { ok, messageId } or { ok: false, code }. "ok" means Meta accepted it, not that it was delivered. */
const sendText = async (to, body, request = fetch) => {
  const version = setting('WHATSAPP_API_VERSION') || 'v27.0';
  try {
    const response = await request(`https://graph.facebook.com/${version}/${setting('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${setting('WHATSAPP_ACCESS_TOKEN')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body } }),
      signal: AbortSignal.timeout(15000),
    });
    const answer = await response.json().catch(() => ({}));
    const messageId = answer.messages && answer.messages[0] && answer.messages[0].id;
    if (response.ok && messageId) return { ok: true, messageId };
    logger.error('WhatsApp refused a message', { status: response.status, code: answer.error && answer.error.code });
    return { ok: false, code: (answer.error && answer.error.code) || response.status };
  } catch (error) {
    logger.error('WhatsApp could not be reached', { name: error.name });
    return { ok: false, code: 'unreachable' };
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
      for (const s of value.statuses || []) statuses.push({ id: String(s.id), status: String(s.status) });
    }
  }
  return { messages, statuses };
};

module.exports = { canSend, canReceive, windowOpen, sendText, validSignature, validChallenge, parseEvents };
