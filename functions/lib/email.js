const sgMail = require('@sendgrid/mail');
const logger = require('firebase-functions/logger');

const apiKey = () => process.env.SENDGRID_API_KEY || '';
// No default addresses: customer details must never go to a mailbox the owner did not choose.
const adminEmail = () => process.env.ADMIN_EMAIL || '';
const fromEmail = () => process.env.MAIL_FROM || '';
const configured = () => Boolean(apiKey() && adminEmail() && fromEmail());
const PORTAL = 'https://safari-tour-701eb.web.app/admin/';

const escapeHtml = (value) => String(value === undefined || value === null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const money = (amount) => `USD ${Number(amount).toLocaleString('en-US')}`;

/** Returns 'sent', 'failed' or 'not_configured'. Never throws: a mail outage must not lose a booking. */
const send = async (message) => {
  if (!configured()) return 'not_configured';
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

const supplierReceived = (supplier) => ({
  to: supplier.email,
  subject: 'We received your partner application',
  html: layout('Thank you for applying', `
    <p>Dear ${escapeHtml(supplier.contactName)},</p><p>We have received the application for ${escapeHtml(supplier.name)}.
    It is not approved yet. Our team will review it and contact you if we need documents.</p>`),
});
const supplierAlert = (supplier) => ({
  to: adminEmail(),
  subject: `New supplier application: ${supplier.name}`,
  text: `${supplier.name} (${supplier.type}), ${supplier.location}, ${supplier.country}

Review it at ${PORTAL}#suppliers`,
});
// Task emails carry titles only. Customer details stay in the portal.
const taskAssigned = (person, task) => ({
  to: person.email,
  subject: `New task: ${task.title}`,
  text: `Hello ${person.name},

You have a new task: ${task.title}${task.dueDate ? `
Due: ${task.dueDate}` : ''}

${PORTAL}#tasks`,
});
const taskDigest = (person, tasks, date) => ({
  to: person.email,
  subject: `${tasks.length} task${tasks.length === 1 ? '' : 's'} due`,
  text: `Hello ${person.name},

${tasks.map((t) => `- ${t.title} (${t.dueDate < date ? `overdue since ${t.dueDate}` : 'due today'})`).join('\n')}

${PORTAL}#tasks`,
});
const reviewRequest = (booking) => ({
  to: booking.customer.email,
  subject: `How was your ${booking.packageTitle}?`,
  html: layout('Thank you for travelling with us', `
    <p>Dear ${escapeHtml(booking.customer.name)},</p><p>We would like to hear about your safari, good or bad.</p>
    <p><a href="https://safari-tour-701eb.web.app/reviews.html">Write a review</a></p>`),
});

module.exports = {
  configured, supplierReceived, supplierAlert, taskAssigned, taskDigest, reviewRequest,
  escapeHtml, send, bookingReceived, bookingAlert, bookingStatus, inquiryReceived, inquiryAlert,
};
