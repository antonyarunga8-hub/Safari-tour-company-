export const errorMessage = (error) => {
  const code = String(error?.code || '').replace(/^(functions|firestore|storage)\//, '');
  if (['invalid-argument', 'failed-precondition', 'not-found'].includes(code) && error.message) return error.message;
  if (['permission-denied', 'unauthenticated', 'unauthorized'].includes(code)) {
    return 'The server refused this. Your account may no longer have administrator access.';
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
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `wild-safari-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Only secure web addresses and files on this site may be used as images. */
export const isImageUrl = (url) => /^https:\/\/[^\s"'<>]+$/.test(url) || /^\/(?!\/)[^\s"'<>]+$/.test(url);

export const slugify = (title) => title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
