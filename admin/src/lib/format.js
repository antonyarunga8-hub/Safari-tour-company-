export const errorMessage = (error) => {
  const code = String(error?.code || '').replace(/^(functions|firestore|storage)\//, '');
  if (['invalid-argument', 'failed-precondition', 'not-found', 'unavailable'].includes(code) && error.message) return error.message;
  if (['permission-denied', 'unauthenticated', 'unauthorized'].includes(code)) {
    return 'The server refused this. Your role may not include this, or your access has changed.';
  }
  return 'This did not work and nothing was changed. Check your connection and try again.';
};

export const millis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  return Date.parse(value) || 0;
};

const day = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const formatDateTime = (value) => {
  const ms = millis(value);
  return ms ? new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown date';
};
export const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(value);

export const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** Bookings made before the current site stored contact details and dates in other shapes. */
export const toBooking = (raw) => {
  const customer = raw.customer || {};
  const status = TRANSITIONS[raw.status] ? raw.status : 'pending';
  let dates = 'To be agreed';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.startDate || '')) dates = `${day(raw.startDate)} to ${day(raw.endDate || raw.startDate)}`;
  else if (typeof raw.travelDates === 'string' && raw.travelDates) dates = raw.travelDates;
  else if (raw.travelDates?.start) dates = day(millis(raw.travelDates.start));
  return {
    ...raw,
    status,
    dates,
    type: raw.type === 'quote' ? 'quote' : 'booking',
    reference: raw.reference || raw.id,
    name: customer.name || raw.name || 'Name not given',
    email: customer.email || raw.email || '',
    phone: customer.phone || raw.phone || '',
    guests: Number(raw.guests) || null,
    title: raw.packageTitle || raw.packageId || 'Custom safari',
    totalPrice: Number(raw.totalPrice) || null,
    createdMs: millis(raw.createdAt),
  };
};

/** Spreadsheets run cells that start with these characters, so text from visitors is neutralised. */
const csvCell = (value) => {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value !== 'number' && /^\s*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const toCsv = (headers, rows) => [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

export const downloadCsv = (name, headers, rows) => {
  saveFile(new Blob(['\ufeff', toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }), `wild-safari-${name}-${new Date().toISOString().slice(0, 10)}.csv`);
};
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Dates without a time, as 2027-01-04. The business day is Nairobi time. */
export const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
export const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
export const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
export const formatDay = (date) => (date ? day(date) : '');

/** One form per phone number, the same as the server uses. */
export const phoneDigits = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (/^0\d{9}$/.test(digits)) digits = `254${digits.slice(1)}`;
  return digits;
};

/** Only secure web addresses and files on this site may be used as images. */
export const isImageUrl = (url) => /^https:\/\/[^\s"'<>]+$/.test(url) || /^\/(?!\/)[^\s"'<>]+$/.test(url);

export const slugify = (title) => title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
