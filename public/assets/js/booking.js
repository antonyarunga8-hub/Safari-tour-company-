/** Booking and quote request dialog on the package page. */
import { getAttribution } from './attribution.js';
import { auth, onAuthChange, callFunction, functionErrorMessage } from './firebase-config.js';
import { escapeHtml, formatCurrency, formatDate, openDialog, setFieldError, validateFields } from './ui.js';
import { whatsappLink } from './site-config.js';

const TOTAL_STEPS = 4;
const MAX_QUOTE_GUESTS = 50;
const DAY_MS = 86400000;

/** The first and last day both count, so a 7-day safari ends six days after it starts. */
export const endDate = (start, duration) => new Date(Date.parse(`${start}T00:00:00Z`) + (duration - 1) * DAY_MS).toISOString().slice(0, 10);

export const initBooking = (pkg, prefill = {}) => {
  const byId = (id) => document.getElementById(id);
  const modal = byId('booking-modal');
  const form = byId('multi-step-booking-form');
  const fields = {
    startDate: byId('start-date'), guests: byId('guest-count'), roomType: byId('room-type'), name: byId('contact-name'),
    email: byId('contact-email'), phone: byId('contact-phone'), specialRequests: byId('special-requests'), termsAccepted: byId('terms-agree'),
  };
  const next = byId('btn-next');
  const prev = byId('btn-prev');
  const submit = byId('btn-submit');
  const problem = byId('booking-error');
  let step = 1;
  let quote = false;
  let sending = false;
  let close = () => {};

  fields.startDate.min = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
  if (prefill.date >= fields.startDate.min) fields.startDate.value = prefill.date;
  if (Number(prefill.guests) >= 1) fields.guests.value = Math.min(Number(prefill.guests), pkg.maxGuests);

  const showProblem = (message) => {
    problem.textContent = message || '';
    problem.classList.toggle('hidden', !message);
  };

  const showStep = (target, focus = true) => {
    step = target;
    for (let i = 1; i <= TOTAL_STEPS; i++) byId(`step-${i}`).classList.toggle('hidden', i !== step);
    modal.querySelectorAll('.step-item').forEach((item, i) => {
      item.classList.toggle('active', i + 1 === step);
      item.classList.toggle('completed', i + 1 < step);
      if (i + 1 === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    prev.classList.toggle('hidden', step === 1);
    next.classList.toggle('hidden', step === TOTAL_STEPS);
    submit.classList.toggle('hidden', step !== TOTAL_STEPS);
    submit.textContent = quote ? 'Send Quote Request' : 'Send Booking Request';
    if (focus) byId(`step-${step}`).querySelector('input, select, textarea')?.focus();
  };

  const updateSummary = () => {
    const start = fields.startDate.value;
    const end = start ? endDate(start, pkg.duration) : '';
    byId('end-date').value = end ? formatDate(end) : '';
    const rows = [
      ['Safari', pkg.title], ['Destination', pkg.destination], ['Duration', `${pkg.duration} days`],
      ['Travellers', fields.guests.value], ['Dates', start ? `${formatDate(start)} to ${formatDate(end)}` : ''],
      ['Accommodation', fields.roomType.selectedOptions[0].textContent], ['Contact', `${fields.name.value}, ${fields.email.value}, ${fields.phone.value}`],
    ];
    byId('booking-summary-box').innerHTML = `<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>`;
    byId('booking-total-price').textContent = quote ? 'We will send you a quote' : formatCurrency(pkg.price * Number(fields.guests.value || 0));
    byId('booking-total-note').textContent = quote ? '' : `${formatCurrency(pkg.price)} starting price × ${fields.guests.value} travellers. Our team will confirm the final price.`;
  };

  const stepIsValid = () => validateFields([...byId(`step-${step}`).querySelectorAll('input:not([readonly]), select, textarea')]);

  const prefillUser = () => {
    if (!fields.name.value) fields.name.value = auth.currentUser?.displayName || '';
    if (!fields.email.value) fields.email.value = auth.currentUser?.email || '';
  };
  onAuthChange(prefillUser);

  const open = (asQuote) => {
    quote = asQuote;
    byId('booking-modal-title').textContent = quote ? 'Request a Custom Safari Quote' : 'Request This Safari';
    fields.guests.max = quote ? MAX_QUOTE_GUESTS : pkg.maxGuests;
    byId('guest-hint').textContent = quote ? '' : `Up to ${pkg.maxGuests} travellers. For a larger group, request a custom quote.`;
    showProblem('');
    showStep(1, false);
    updateSummary();
    close = openDialog(modal);
    fields.startDate.focus();
  };

  const showReceived = ({ reference }) => {
    byId('booking-form-view').classList.add('hidden');
    const view = byId('booking-done-view');
    view.innerHTML = `
      <h3 tabindex="-1">${quote ? 'Quote request received' : 'Booking request received'}</h3>
      <p>Your reference is <strong class="booking-reference">${escapeHtml(reference)}</strong>. Please keep it.</p>
      <p><strong>Your safari is not confirmed yet.</strong> Our team will check availability and contact you at ${escapeHtml(fields.email.value.trim())} or ${escapeHtml(fields.phone.value.trim())}.</p>
      <div class="button-row">
        <a class="btn btn-outline" target="_blank" rel="noopener" href="${whatsappLink(`Hello, I have just sent a request. My reference is ${reference}.`)}">Message us on WhatsApp</a>
        ${auth.currentUser ? '<a class="btn btn-outline" href="/account.html">View my trips</a>' : ''}
        <button type="button" class="btn btn-primary" id="booking-done">Done</button>
      </div>`;
    view.classList.remove('hidden');
    view.querySelector('h3').focus();
    byId('booking-done').addEventListener('click', () => close());
    form.reset();
  };

  const send = async () => {
    if (sending || !stepIsValid()) return;
    sending = true;
    submit.disabled = true;
    submit.textContent = 'Sending...';
    showProblem('');
    try {
      showReceived(await callFunction('createBooking', {
        type: quote ? 'quote' : 'booking',
        packageId: pkg.id,
        startDate: fields.startDate.value,
        guests: Number(fields.guests.value),
        roomType: fields.roomType.value,
        name: fields.name.value.trim(),
        email: fields.email.value.trim(),
        phone: fields.phone.value.trim(),
        specialRequests: fields.specialRequests.value,
        termsAccepted: fields.termsAccepted.checked,
        website: form.elements.website.value,
        attribution: getAttribution(),
      }));
    } catch (error) {
      const message = functionErrorMessage(error);
      const field = fields[error.details?.field];
      if (field) {
        showStep(Number(field.closest('.form-step').id.replace('step-', '')));
        setFieldError(field, message);
      }
      showProblem(message);
    } finally {
      sending = false;
      submit.disabled = false;
      submit.textContent = quote ? 'Send Quote Request' : 'Send Booking Request';
    }
  };

  const reopen = (asQuote) => {
    byId('booking-form-view').classList.remove('hidden');
    byId('booking-done-view').classList.add('hidden');
    prefillUser();
    open(asQuote);
  };
  byId('start-booking-btn').addEventListener('click', () => reopen(false));
  byId('start-quote-btn').addEventListener('click', () => reopen(true));
  modal.querySelector('.btn-close').addEventListener('click', () => close());
  modal.querySelector('.modal-backdrop').addEventListener('click', () => close());
  prev.addEventListener('click', () => { showProblem(''); showStep(step - 1); });
  form.addEventListener('input', updateSummary);
  // Enter moves forward; only the last step sends.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (step === TOTAL_STEPS) send();
    else if (stepIsValid()) {
      showProblem('');
      updateSummary();
      showStep(step + 1);
    }
  });
};
