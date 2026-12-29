/** Field types used by the record definitions. Each returns a clean value or throws ValidationError. */
const { ValidationError, DOC_ID_RE, text, email } = require('./validation');

const PHONE_RE = /^\+?[0-9][0-9 ()-]{5,18}[0-9]$/;
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const isWebUrl = (value) => /^https:\/\/[^\s"'<>]+$/.test(value) && value.length <= 2000;
// Uploads to the local storage emulator have no https address. The variable exists only inside the emulator.
const isEmulatorUpload = (value) => process.env.FUNCTIONS_EMULATOR === 'true' && /^http:\/\/127\.0\.0\.1:9399\/[^\s"'<>]+$/.test(value);
const isImageUrl = (value) => isWebUrl(value) || /^\/(?!\/)[^\s"'<>]+$/.test(value) || isEmulatorUpload(value);
const empty = (value) => value === undefined || value === null || value === '';

/** One comparable form per number: "0702 398 699", "+254702398699" and "254702398699" are the same phone. */
const phoneDigits = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (/^0\d{9}$/.test(digits)) digits = `254${digits.slice(1)}`;
  return digits;
};

const type = (parse, blank = null) => (label, options = {}) => ({
  label,
  required: false,
  ...options,
  blank: options.blank === undefined ? blank : options.blank,
  parse: (data, name) => parse(data, name, { label, ...options }),
});

const fail = (name, message) => { throw new ValidationError(name, message); };

const F = {
  text: type((data, name, { label, max = 200, multiline = false }) => text(data, name, { max, label, multiline }), ''),
  email: type((data, name) => email(data, name), ''),
  phone: type((data, name) => {
    const value = text(data, name, { max: 20, label: 'Phone number' });
    if (!PHONE_RE.test(value)) fail(name, 'Enter a valid phone number, for example +254 700 000 000.');
    return value;
  }, ''),
  choice: type((data, name, { label, of }) => (of.includes(data[name]) ? data[name] : fail(name, `${label} is not valid.`))),
  date: type((data, name, { label }) => (isDate(data[name]) ? data[name] : fail(name, `${label} must be a valid date.`))),
  number: type((data, name, { label, min = 0, max = 100000000, whole = false }) => {
    const value = data[name];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (whole && !Number.isInteger(value))) {
      fail(name, `${label} must be a ${whole ? 'whole ' : ''}number from ${min} to ${max}.`);
    }
    return value;
  }),
  flag: type((data, name, { label }) => (typeof data[name] === 'boolean' ? data[name] : fail(name, `${label} must be yes or no.`)), false),
  list: type((data, name, { label, max = 30, itemMax = 300, of }) => {
    if (!Array.isArray(data[name]) || data[name].length > max) fail(name, `${label} must be a list of up to ${max} items.`);
    const items = data[name].map((item) => text({ item }, 'item', { max: itemMax, label })).filter(Boolean);
    if (of && items.some((item) => !of.includes(item))) fail(name, `${label} contains an unknown value.`);
    return [...new Set(items)];
  }, []),
  url: type((data, name, { label }) => (typeof data[name] === 'string' && isWebUrl(data[name].trim()) ? data[name].trim() : fail(name, `${label} must start with https://.`)), ''),
  image: type((data, name, { label }) => (typeof data[name] === 'string' && isImageUrl(data[name].trim()) ? data[name].trim() : fail(name, `${label} must be an uploaded photo or an https:// address.`)), ''),
  /** Link to another record. Existence is checked inside the transaction. */
  ref: type((data, name, { label }) => (typeof data[name] === 'string' && DOC_ID_RE.test(data[name]) ? data[name] : fail(name, `${label} is not valid.`))),
  /** Link to a staff member who must be active and hold the area. */
  staff: type((data, name, { label }) => (typeof data[name] === 'string' && DOC_ID_RE.test(data[name]) ? data[name] : fail(name, `${label} is not valid.`))),
  numbers: type((data, name, { label, keys }) => {
    const value = data[name];
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(name, `${label} is not valid.`);
    const result = {};
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) fail(name, `${label} contains an unknown figure.`);
      if (empty(value[key])) continue;
      if (typeof value[key] !== 'number' || !(value[key] >= 0) || value[key] > 1e9) fail(name, `${label} must be positive numbers.`);
      result[key] = value[key];
    }
    return result;
  }, {}),
  /** Closed dates: [{ from, to, note }] */
  periods: type((data, name, { label, max = 60 }) => {
    if (!Array.isArray(data[name]) || data[name].length > max) fail(name, `${label} must be a list of up to ${max} periods.`);
    return data[name].map((p) => {
      if (!p || !isDate(p.from) || !isDate(p.to) || p.to < p.from) fail(name, `${label}: each period needs a start date and an end date after it.`);
      return { from: p.from, to: p.to, note: text(p, 'note', { max: 200, label }) };
    }).sort((a, b) => a.from.localeCompare(b.from));
  }, []),
  /** A list of small records with their own fields. Unknown keys from older documents are dropped. */
  items: type((data, name, { label, max = 30, of }) => {
    if (!Array.isArray(data[name]) || data[name].length > max) fail(name, `${label} must be a list of up to ${max} items.`);
    return data[name].map((item) => {
      if (!item || typeof item !== 'object') fail(name, `${label} is not valid.`);
      return clean(of, Object.fromEntries(Object.entries(item).filter(([key]) => of[key])), true);
    });
  }, []),
  images: type((data, name, { label, max = 30 }) => {
    if (!Array.isArray(data[name]) || data[name].length > max || data[name].some((url) => typeof url !== 'string' || !isImageUrl(url))) fail(name, `${label} must be up to ${max} photos.`);
    return [...new Set(data[name])];
  }, []),
  checks: type((data, name, { label, keys }) => {
    const value = data[name];
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(name, `${label} is not valid.`);
    return Object.fromEntries(Object.entries(value).map(([key, done]) => {
      if (!keys.includes(key) || typeof done !== 'boolean') fail(name, `${label} contains an unknown step.`);
      return [key, done];
    }));
  }, {}),
};

/** Returns only the fields that were sent; fills in blanks for a new record. */
const clean = (fields, input, creating) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('form', 'The request is not valid.');
  for (const key of Object.keys(input)) if (!fields[key]) fail(key, `"${key}" cannot be changed here.`);
  const result = {};
  for (const [name, field] of Object.entries(fields)) {
    if (!(name in input) && !creating) continue;
    if (empty(input[name])) {
      if (creating && field.initial !== undefined) result[name] = field.initial;
      else if (field.required) fail(name, `${field.label} is required.`);
      else result[name] = field.blank;
    } else {
      result[name] = field.parse(input, name);
      if (field.required && result[name] === '') fail(name, `${field.label} is required.`);
    }
  }
  return result;
};

const slugify = (value) => String(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

module.exports = { F, clean, slugify, phoneDigits, isDate, isWebUrl };
