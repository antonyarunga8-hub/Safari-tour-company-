const sgMail = require('@sendgrid/mail');
const logger = require('firebase-functions/logger');

const apiKey = () => process.env.SENDGRID_API_KEY || '';
const adminEmail = () => process.env.ADMIN_EMAIL || 'admin@wildsafaritours.com';
const fromEmail = () => process.env.MAIL_FROM || 'no-reply@wildsafaritours.com';

const escapeHtml = (value) => String(value === undefined || value === null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const money = (amount) => `USD ${Number(amount).toLocaleString('en-US')}`;

/** Returns 'sent', 'failed' or 'not_configured'. Never throws: a mail outage must not lose a booking. */
const send = async (message) => {
  if (!apiKey()) return 'not_configured';
  try {
    sgMail.setApiKey(apiKey());
    await sgMail.send({ from: fromEmail(), ...message });
    return 'sent';
  } catch (error) {
    // SendGrid errors can echo recipients, so log only the status code.
    logger.error('Email delivery failed', { code: error.code });
    return 'failed';
  }
};

const layout = (heading, body) => `
  <div style="font-family: Arial, sans-serif; color: #1A1A1A; max-width: 600px;">
    <h1 style="color: #2D5016;">Wild Safari Tours</h1>
    <h2>${escapeHtml(heading)}</h2>
    ${body}
  </div>`;

const bookingRows = (booking) => {
  const rows = [
    ['Reference', booking.reference],
    ['Safari', booking.packageTitle],
    ['Travellers', booking.guests],
    ['Travel dates', booking.travelDates],
  ];
  if (booking.totalPrice) rows.push(['Estimated total', money(booking.totalPrice)]);
  return `<ul>${rows.map(([k, v]) => `<li><strong>${k}:</strong> ${escapeHtml(v)}</li>`).join('')}</ul>`;
};

const bookingReceived = (booking) => {
  const quote = booking.type === 'quote';
  return {
    to: booking.customer.email,
    subject: `${quote ? 'Quote' : 'Booking'} request received: ${booking.packageTitle}`,
    html: layout(`We have received your ${quote ? 'quote' : 'booking'} request`, `
      <p>Dear ${escapeHtml(booking.customer.name)},</p>
      <p>Thank you for choosing Wild Safari Tours. This is not a confirmation yet:
      our team will check availability and contact you.</p>
      ${bookingRows(booking)}`),
  };
};

const bookingAlert = (booking) => ({
  to: adminEmail(),
  subject: `New ${booking.type || 'booking'} request ${booking.reference || ''}: ${booking.packageTitle}`,
  html: layout('New request', `
    <p>From ${escapeHtml(booking.customer.name)}, ${escapeHtml(booking.customer.email)}, ${escapeHtml(booking.customer.phone)}</p>
    ${bookingRows(booking)}
    <p>${escapeHtml(booking.specialRequests)}</p>`),
});

const STATUS_COPY = {
  confirmed: ['Your safari is confirmed', 'Our team has confirmed your safari. We will be in touch with your travel details.'],
  cancelled: ['Your safari request has been cancelled', 'Your request has been cancelled. If you did not expect this, please contact us.'],
};

const bookingStatus = (booking) => {
  const copy = STATUS_COPY[booking.status];
  if (!copy) return null;
  return {
    to: booking.customer.email,
    subject: `${copy[0]}: ${booking.packageTitle}`,
    html: layout(copy[0], `<p>Dear ${escapeHtml(booking.customer.name)},</p><p>${copy[1]}</p>${bookingRows(booking)}`),
  };
};

const inquiryReceived = (inquiry) => ({
  to: inquiry.email,
  subject: 'We received your message',
  html: layout('Thank you for getting in touch', `
    <p>Dear ${escapeHtml(inquiry.name)},</p><p>We have received your message and will reply shortly.</p>`),
});

const inquiryAlert = (inquiry) => ({
  to: adminEmail(),
  replyTo: inquiry.email,
  subject: `New inquiry (${inquiry.subject})`,
  text: `From: ${inquiry.name} (${inquiry.email}${inquiry.phone ? `, ${inquiry.phone}` : ''})\n\n${inquiry.message}`,
});

module.exports = {
  escapeHtml, send, bookingReceived, bookingAlert, bookingStatus, inquiryReceived, inquiryAlert,
};
