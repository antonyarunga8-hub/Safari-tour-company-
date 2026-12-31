/** What each connection needs, and whether the values can be right. Returns names and advice, never values. */
const crypto = require('crypto');

const setting = (name) => (process.env[name] || '').trim();
const isEmail = (value) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);

/** SendGrid shows the key as base64 of a DER public key. A PEM block works too. */
const publicKey = (value) => {
  try {
    return value.includes('BEGIN') ? crypto.createPublicKey(value.replace(/\\n/g, '\n'))
      : crypto.createPublicKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'spki' });
  } catch {
    return null;
  }
};

const VERSION = [(v) => /^v\d{2}\.\d$/.test(v), 'Write it like v27.0.'];
const CHECKS = {
  FACEBOOK_PAGE_ID: [(v) => /^\d{5,30}$/.test(v), 'This is the numeric id of the Page.'],
  FACEBOOK_API_VERSION: VERSION,
  SENDGRID_API_KEY: [(v) => v.startsWith('SG.'), 'A SendGrid key starts with "SG.".'],
  ADMIN_EMAIL: [isEmail, 'This must be one email address.'],
  MAIL_FROM: [isEmail, 'This must be one email address that SendGrid has verified.'],
  SENDGRID_WEBHOOK_PUBLIC_KEY: [(v) => Boolean(publicKey(v)), 'This is not a public key. Copy it from the signed event webhook in SendGrid.'],
  WHATSAPP_PHONE_NUMBER_ID: [(v) => /^\d{5,30}$/.test(v), 'This is the numeric id from Meta, not the phone number itself.'],
  WHATSAPP_APP_SECRET: [(v) => /^[0-9a-f]{32}$/i.test(v), 'A Meta app secret has 32 letters and digits.'],
  WHATSAPP_VERIFY_TOKEN: [(v) => v.length >= 20, 'Use at least 20 characters that nobody can guess.'],
  WHATSAPP_API_VERSION: VERSION,
};
const NEEDS = {
  facebook: ['FACEBOOK_PAGE_ID', 'FACEBOOK_PAGE_TOKEN'],
  email: ['SENDGRID_API_KEY', 'ADMIN_EMAIL', 'MAIL_FROM'],
  emailTracking: ['SENDGRID_WEBHOOK_PUBLIC_KEY'],
  whatsappSend: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
  whatsappReceive: ['WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN'],
};
const OPTIONAL = { facebook: ['FACEBOOK_API_VERSION'], whatsappSend: ['WHATSAPP_API_VERSION'] };

const inspect = (name) => ({
  ready: NEEDS[name].every((key) => setting(key)),
  missing: NEEDS[name].filter((key) => !setting(key)),
  problems: [...NEEDS[name], ...(OPTIONAL[name] || [])].filter((key) => setting(key) && CHECKS[key] && !CHECKS[key][0](setting(key))).map((key) => `${key}: ${CHECKS[key][1]}`),
});
const inspectAll = () => Object.fromEntries(Object.keys(NEEDS).map((name) => [name, inspect(name)]));

module.exports = { setting, publicKey, inspect, inspectAll, NEEDS };
