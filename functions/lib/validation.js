const EMAIL_RE = /^[^\s@<>"',;:\\()[\]]+@[^\s@<>"',;:\\()[\]]+\.[^\s@<>"',;:\\()[\]]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9 ()-]{5,18}[0-9]$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

const BOOKING_TYPES = ['booking', 'quote'];
const ROOM_TYPES = ['luxury', 'lodge', 'mid-range'];
const INQUIRY_SUBJECTS = ['booking', 'custom', 'support', 'other'];
const DEFAULT_MAX_GUESTS = 20;
const MAX_QUOTE_GUESTS = 50;
const MAX_ADVANCE_DAYS = 3 * 365;
const DAY_MS = 24 * 60 * 60 * 1000;

class ValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

// Control characters have no place in any of our fields and enable email header injection.
const stripControl = (value, multiline) => Array.from(value)
  .filter((ch) => {
    const code = ch.charCodeAt(0);
    if (code === 127) return false;
    return code >= 32 || (multiline && (code === 10 || code === 9));
  })
  .join('');

const text = (data, field, { min = 0, max, label = field, multiline = false }) => {
  const raw = data[field];
  if (raw === undefined || raw === null || raw === '') {
    if (min > 0) throw new ValidationError(field, `${label} is required.`);
    return '';
  }
  if (typeof raw !== 'string') throw new ValidationError(field, `${label} must be text.`);
  const value = stripControl(raw.replace(/\r\n?/g, '\n'), multiline).trim();
  if (value.length < min) throw new ValidationError(field, `${label} is too short.`);
  if (value.length > max) throw new ValidationError(field, `${label} must be ${max} characters or fewer.`);
  return value;
};

const email = (data, field = 'email') => {
  const value = text(data, field, { min: 3, max: 254, label: 'Email address' }).toLowerCase();
  if (!EMAIL_RE.test(value)) throw new ValidationError(field, 'Enter a valid email address.');
  return value;
};

const phone = (data, required) => {
  const value = text(data, 'phone', { min: required ? 1 : 0, max: 20, label: 'Phone number' });
  if (value && !PHONE_RE.test(value)) {
    throw new ValidationError('phone', 'Enter a valid phone number, for example +254 700 000 000.');
  }
  return value;
};

const oneOf = (data, field, allowed, label) => {
  if (!allowed.includes(data[field])) throw new ValidationError(field, `${label} is not valid.`);
  return data[field];
};

const parseDate = (value) => {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects dates such as 2027-02-30, which Date would silently roll over.
  return !isNaN(date) && date.toISOString().slice(0, 10) === value ? date : null;
};

const startDate = (data, now) => {
  const date = parseDate(data.startDate);
  if (!date) throw new ValidationError('startDate', 'Choose a valid start date.');
  const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  if (date <= today) throw new ValidationError('startDate', 'The start date must be in the future.');
  if (date - today > MAX_ADVANCE_DAYS * DAY_MS) {
    throw new ValidationError('startDate', 'The start date is too far ahead.');
  }
  return data.startDate;
};

const requireObject = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ValidationError('form', 'The request is not valid.');
  }
  // Hidden form field. People never see it; simple bots fill it in.
  if (data.website) throw new ValidationError('form', 'The request could not be accepted.');
};

/** Campaign tags from the link the visitor arrived on. Anything unexpected is dropped, never refused. */
const attribution = (data) => {
  const raw = data.attribution;
  if (!raw || typeof raw !== 'object') return {};
  const tags = {};
  for (const key of ['source', 'medium', 'campaign', 'content']) {
    if (typeof raw[key] === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(raw[key])) tags[key] = raw[key].toLowerCase();
  }
  return Object.keys(tags).length ? { attribution: tags } : {};
};

const extraNames = (data) => {
  if (data.extras === undefined || data.extras === null) return [];
  if (!Array.isArray(data.extras) || data.extras.length > 20 || data.extras.some((name) => typeof name !== 'string' || name.length > 120)) {
    throw new ValidationError('extras', 'The optional extras are not valid.');
  }
  return [...new Set(data.extras)];
};

const validateBooking = (data, now = new Date()) => {
  requireObject(data);
  const type = oneOf(data, 'type', BOOKING_TYPES, 'Request type');
  if (typeof data.packageId !== 'string' || !DOC_ID_RE.test(data.packageId)) {
    throw new ValidationError('packageId', 'Choose a safari package.');
  }
  const limit = type === 'quote' ? MAX_QUOTE_GUESTS : DEFAULT_MAX_GUESTS;
  if (!Number.isInteger(data.guests) || data.guests < 1 || data.guests > limit) {
    throw new ValidationError('guests', `Number of travellers must be between 1 and ${limit}.`);
  }
  if (data.termsAccepted !== true) {
    throw new ValidationError('termsAccepted', 'Please accept the booking terms.');
  }
  return {
    type,
    packageId: data.packageId,
    guests: data.guests,
    startDate: startDate(data, now),
    roomType: oneOf(data, 'roomType', ROOM_TYPES, 'Accommodation'),
    customer: {
      name: text(data, 'name', { min: 2, max: 100, label: 'Full name' }),
      email: email(data),
      phone: phone(data, true),
    },
    specialRequests: text(data, 'specialRequests', { max: 2000, label: 'Special requests', multiline: true }),
    extras: extraNames(data),
    ...attribution(data),
  };
};

const validateInquiry = (data) => {
  requireObject(data);
  return {
    name: text(data, 'name', { min: 2, max: 100, label: 'Full name' }),
    email: email(data),
    phone: phone(data, false),
    subject: oneOf(data, 'subject', INQUIRY_SUBJECTS, 'Subject'),
    message: text(data, 'message', { min: 10, max: 5000, label: 'Message', multiline: true }),
    ...attribution(data),
  };
};

const validateSubscription = (data) => {
  requireObject(data);
  return { email: email(data) };
};

module.exports = {
  ValidationError,
  DOC_ID_RE,
  DEFAULT_MAX_GUESTS,
  DAY_MS,
  startDate,
  oneOf,
  ROOM_TYPES,
  extraNames,
  validateBooking,
  validateInquiry,
  validateSubscription,
  text,
  email,
};
