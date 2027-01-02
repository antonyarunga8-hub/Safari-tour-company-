const sgMail = require('@sendgrid/mail');
const logger = require('firebase-functions/logger');

const apiKey = () => process.env.SENDGRID_API_KEY || '';
// No default addresses: customer details must never go to a mailbox the owner did not choose.
const adminEmail = () => process.env.ADMIN_EMAIL || '';
const fromEmail = () => process.env.MAIL_FROM || '';
const configured = () => Boolean(apiKey() && adminEmail() && fromEmail());
const PORTAL = 'https://safari-tour-701eb.web.app/admin/';
// PNG, because many mail programs do not show SVG. The name is read when pictures are blocked.
const LOGO = 'https://safari-tour-701eb.web.app/assets/brand/email-logo.png';

const escapeHtml = (value) => String(value === undefined || value === null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const money = (amount) => `USD ${Number(amount).toLocaleString('en-US')}`;

/** SendGrid would otherwise rewrite links and count opens. Our links can hold a customer's private key. */
const NO_TRACKING = { clickTracking: { enable: false, enableText: false }, openTracking: { enable: false } };
/**
 * One attempt. "sent" means SendGrid accepted it, not that it arrived. `temporary`: worth another try.
 * Never throws: a mail outage must not lose a booking. Emails go out through lib/outbox.js, which keeps the record.
 */
const attempt = async (message) => {
  if (!configured()) return { result: 'not_configured' };
  try {
    sgMail.setApiKey(apiKey());
    sgMail.setTimeout(15000);
    // No error means accepted. A missing detail in the answer must not lead to a second copy.
    const answer = await sgMail.send({ from: fromEmail(), trackingSettings: NO_TRACKING, ...message });
    const response = Array.isArray(answer) ? answer[0] : null;
    return { result: 'sent', messageId: (response && response.headers && response.headers['x-message-id']) || null };
  } catch (error) {
    const status = Number(error.code) || 0;
    // SendGrid errors can echo recipients, so log only the status code.
    logger.error('Email was not accepted', { code: error.code });
    return { result: 'failed', code: status || 'nothing', temporary: !status || status === 429 || status >= 500 };
  }
};

const layout = (heading, body) => `
  <div style="font-family: Arial, sans-serif; color: #1A1A1A; max-width: 600px;">
    <h1 style="color: #2D5016;"><img src="${LOGO}" alt="Wild Safari Tours" width="220" style="border:0;max-width:100%;"></h1>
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
  for (const extra of booking.extras || []) rows.push(['Optional extra', extra.name]);
  if (booking.totalPrice) rows.push([booking.type === 'quote' ? 'Quoted total' : 'Estimated total', money(booking.totalPrice)]);
  return `<ul>${rows.map(([k, v]) => `<li><strong>${k}:</strong> ${escapeHtml(v)}</li>`).join('')}</ul>`;
};

const button = (link, label) => `<p><a href="${escapeHtml(link)}" style="background:#2D5016;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;">${escapeHtml(label)}</a></p>
  <p>This link is private to you. Please do not forward it.</p>`;
const paragraphs = (value) => escapeHtml(value).split(/\n+/).filter(Boolean).map((line) => `<p>${line}</p>`).join('');

const bookingReceived = (booking, link) => {
  const quote = booking.type === 'quote';
  return {
    to: booking.customer.email,
    subject: `${quote ? 'Quote' : 'Booking'} request received: ${booking.packageTitle}`,
    html: layout(`We have received your ${quote ? 'quote' : 'booking'} request`, `
      <p>Dear ${escapeHtml(booking.customer.name)},</p>
      <p>Thank you for choosing Wild Safari Tours. This is not a confirmation yet:
      our team will check availability and contact you.</p>
      ${bookingRows(booking)}${link ? button(link, 'Follow your request') : ''}`),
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

const bookingStatus = (booking, link) => {
  const copy = STATUS_COPY[booking.status];
  if (!copy) return null;
  return {
    to: booking.customer.email,
    subject: `${copy[0]}: ${booking.packageTitle}`,
    html: layout(copy[0], `<p>Dear ${escapeHtml(booking.customer.name)},</p><p>${copy[1]}</p>${bookingRows(booking)}${link && booking.status === 'confirmed' ? `<p>Please add the names and needs of everyone travelling.</p>${button(link, 'Open your trip')}` : ''}`),
  };
};

const quoteSent = (booking, link) => ({
  to: booking.customer.email,
  subject: `Your quote: ${booking.packageTitle}`,
  html: layout('Your quote is ready', `
    <p>Dear ${escapeHtml(booking.customer.name)},</p>${paragraphs(booking.quote.message)}${bookingRows(booking)}
    <p>You can accept or decline this quote until ${escapeHtml(booking.quote.validUntil)}. Your safari is confirmed only when we tell you so.</p>
    ${button(link, 'Read and answer the quote')}`),
});
const bookingChanged = (booking, reason, link) => ({
  to: booking.customer.email,
  subject: `Your trip details have changed: ${booking.packageTitle}`,
  html: layout('Your trip details have changed', `<p>Dear ${escapeHtml(booking.customer.name)},</p>${paragraphs(reason)}${bookingRows(booking)}${button(link, 'Open your trip')}`),
});
const requestDeclined = (booking, answer, link) => ({
  to: booking.customer.email,
  subject: `About your request: ${booking.packageTitle}`,
  html: layout('We could not make this change', `<p>Dear ${escapeHtml(booking.customer.name)},</p>${paragraphs(answer)}${button(link, 'Open your trip')}`),
});
/** To the team. The reference is enough; details stay in the portal. */
const customerAnswered = (title) => ({ to: adminEmail(), subject: title, text: `${title}\n\n${PORTAL}#bookings` });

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
const supplierRequest = (supplier, message, link) => ({
  to: supplier.email,
  subject: `We need a little more information: ${supplier.name}`,
  html: layout('We need a little more information', `<p>Dear ${escapeHtml(supplier.contactName || supplier.name)},</p>${paragraphs(message)}${button(link, 'Send documents')}`),
});
const SUMMARY = {
  newInquiries: 'New website messages since yesterday', newBookings: 'New booking and quote requests since yesterday', pendingBookings: 'Requests waiting for an answer', acceptedQuotes: 'Accepted quotes to confirm',
  openRequests: 'Changes or cancellations customers asked for', departures: 'Departures in the next 7 days', waitingConversations: 'Conversations waiting for us', lateTasks: 'Late tasks',
  supplierApplications: 'Supplier applications to review', expiringDocuments: 'Supplier documents that expire soon', contentDue: 'Marketing items due in 7 days, not approved', websiteReview: 'Website changes to review',
};
const dailySummary = (person, summary, date) => ({
  to: person.email,
  subject: `Daily summary, ${date}`,
  text: `Hello ${person.name},\n\n${Object.entries(SUMMARY).map(([key, label]) => `${label}: ${summary[key]}`).join('\n')}\n\n${PORTAL}`,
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
  configured, quoteSent, bookingChanged, requestDeclined, customerAnswered, supplierRequest, dailySummary, SUMMARY, supplierReceived, supplierAlert, taskAssigned, taskDigest, reviewRequest,
  escapeHtml, attempt, bookingReceived, bookingAlert, bookingStatus, inquiryReceived, inquiryAlert,
};
