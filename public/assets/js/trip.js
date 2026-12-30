/** A customer's own page for one request: answer a quote, add travellers, ask for a change. */
import { callFunction, functionErrorMessage, onAuthChange } from './firebase-config.js';
import { whatsappLink } from './site-config.js';
import { escapeHtml, formatCurrency, formatDate, setFieldError, showToast, validateFields } from './ui.js';
import { loginUrl } from './auth.js';

const STATUS = {
  pending: ['Awaiting confirmation', 'This safari is not confirmed yet. Our team is checking the details.'],
  confirmed: ['Confirmed', 'Your safari is confirmed.'],
  completed: ['Completed', 'We hope you enjoyed your safari.'],
  cancelled: ['Cancelled', 'This request was cancelled.'],
};
const ROOMS = { luxury: 'Luxury safari tented camp', lodge: 'Premium safari lodge', 'mid-range': 'Classic mid-range lodge' };
const HISTORY = {
  received: 'We received your request', quote_sent: 'We sent a quote', quote_accepted: 'Quote accepted', quote_declined: 'Quote declined', confirmed: 'Safari confirmed', completed: 'Safari completed',
  cancelled: 'Cancelled', changed: 'Trip changed', change_asked: 'You asked for a change', cancel_asked: 'You asked to cancel', request_declined: 'We answered your request',
};
// The key stays after "#", so it is never sent to a server log or another site.
const [bookingId, key] = window.location.hash.slice(1).split('.');
const root = document.getElementById('trip');
const h = escapeHtml;
let trip;

const facts = (rows) => `<dl class="trip-facts">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${h(v)}</dd></div>`).join('')}</dl>`;
const panel = (title, body) => `<section class="panel mb-4"><h2 class="h5">${title}</h2>${body}</section>`;

const statusText = () => {
  if (trip.status === 'pending' && trip.quote?.status === 'sent') return trip.can.answerQuote ? 'Your quote is ready. Please read it below.' : 'Your quote has ended. Ask us for a new one.';
  if (trip.status === 'pending' && trip.quote?.status === 'accepted') return 'You accepted the quote. The safari is confirmed once we have checked availability.';
  return STATUS[trip.status][1];
};

const quoteHtml = () => {
  const { quote } = trip;
  if (!quote || quote.status === 'replaced') return '';
  const answer = trip.can.answerQuote ? `
    <form id="accept-form" novalidate>
      <div class="form-group"><label><input type="checkbox" id="terms" required> I accept this quote and the <a class="text-link" href="/terms.html" target="_blank">booking terms</a>.</label></div>
      <div class="button-row"><button type="submit" class="btn btn-primary">Accept quote</button></div>
    </form>
    <details class="itinerary-item mt-4"><summary>Not what you wanted?</summary>
      <form id="decline-form" class="form-inset" novalidate>
        <div class="form-group"><label class="form-label" for="decline-message">What would suit you better? (Optional)</label><textarea id="decline-message" class="form-control" rows="3" maxlength="1000"></textarea></div>
        <button type="submit" class="btn btn-outline">Decline quote</button>
      </form></details>` : '';
  const state = { accepted: 'You accepted this quote.', declined: 'You declined this quote.' }[quote.status] || (trip.can.answerQuote ? '' : 'This quote can no longer be accepted.');
  return panel('Your quote', `
    <p class="rating-average">${formatCurrency(quote.total)}</p><p class="text-muted">Total for ${h(trip.guests || 'your')} ${trip.guests === 1 ? 'traveller' : 'travellers'}${quote.validUntil ? `, open until ${h(formatDate(quote.validUntil))}` : ''}. No payment is taken on this page.</p>
    ${quote.message ? `<p class="pre-line">${h(quote.message)}</p>` : ''}${state ? `<p><strong>${state}</strong></p>` : ''}${answer}`);
};

const requestHtml = () => {
  const { request } = trip;
  if (!request) return '';
  const what = request.kind === 'cancel' ? 'cancel this trip' : 'change this trip';
  const state = { open: 'We are looking at it and will contact you.', approved: 'We agreed and updated your trip.', declined: 'We could not agree to this.', closed: 'This request is closed.' }[request.status];
  return panel('Your last request', `<p>You asked to ${what}. <strong>${state}</strong></p>${request.message ? `<p class="pre-line text-muted">${h(request.message)}</p>` : ''}${request.answer ? `<p><strong>Our answer:</strong> ${h(request.answer)}</p>` : ''}`);
};

const personRow = (p = {}) => `
  <fieldset class="traveller-row">
    <legend class="form-label">Traveller</legend>
    <div class="grid-2">
      <label>Full name<input class="form-control" name="name" maxlength="100" value="${h(p.name)}"></label>
      <label>Age group<select class="form-control" name="ageGroup"><option value="adult">Adult</option><option value="child"${p.ageGroup === 'child' ? ' selected' : ''}>Child</option></select></label>
      <label>Nationality (optional)<input class="form-control" name="nationality" maxlength="60" value="${h(p.nationality)}"></label>
      <label>Diet, health or access needs (optional)<input class="form-control" name="needs" maxlength="300" value="${h(p.needs)}"></label>
    </div>
  </fieldset>`;
const travellersHtml = () => {
  const t = trip.travellers || {};
  const people = t.people || [];
  if (!trip.can.editTravellers) return '';
  const rows = Math.max(people.length, trip.guests || 1);
  return panel('Travellers', `
    <p>Tell us who is coming and what they need. Only our booking and trip teams can read this.</p>
    <form id="travellers-form" novalidate>
      ${Array.from({ length: rows }, (_, i) => personRow(people[i])).join('')}
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="emergency-name">Emergency contact at home</label><input id="emergency-name" class="form-control" maxlength="100" value="${h(t.emergencyName)}"></div>
        <div class="form-group"><label class="form-label" for="emergency-phone">Their phone</label><input id="emergency-phone" type="tel" class="form-control" maxlength="20" placeholder="+254 700 000 000" value="${h(t.emergencyPhone)}"></div>
      </div>
      <div class="form-group"><label class="form-label" for="arrival">Arrival (flight, date and time)</label><textarea id="arrival" class="form-control" rows="2" maxlength="500">${h(t.arrival)}</textarea></div>
      <button type="submit" class="btn btn-primary">Save travellers</button>
    </form>`);
};

const askHtml = () => (trip.can.ask ? panel('Need something different?', `
  <details class="itinerary-item"><summary>Ask for a change</summary>
    <form id="change-form" class="form-inset" novalidate>
      <div class="form-group"><label class="form-label" for="change-message">What would you like to change?</label><textarea id="change-message" class="form-control" rows="3" required minlength="5" maxlength="2000"></textarea></div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="change-date">New first day (optional)</label><input id="change-date" type="date" class="form-control" min="${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}"></div>
        <div class="form-group"><label class="form-label" for="change-guests">Travellers (optional)</label><input id="change-guests" type="number" class="form-control" min="1" max="50" step="1"></div>
      </div>
      <p class="form-text">Nothing changes until our team agrees. A change can affect the price.</p>
      <button type="submit" class="btn btn-primary">Send request</button>
    </form></details>
  <details class="itinerary-item"><summary>Ask to cancel</summary>
    <form id="cancel-form" class="form-inset" novalidate>
      <div class="form-group"><label class="form-label" for="cancel-message">Reason (optional)</label><textarea id="cancel-message" class="form-control" rows="2" maxlength="2000"></textarea></div>
      <p class="form-text">See the <a class="text-link" href="/terms.html" target="_blank">booking terms</a> for cancellations. Your trip stays as it is until we contact you.</p>
      <button type="submit" class="btn btn-outline">Ask to cancel</button>
    </form></details>`) : '');

const tripInfoHtml = () => {
  const i = trip.tripInfo;
  if (!['confirmed', 'completed'].includes(trip.status)) return '';
  if (!i) return trip.status === 'confirmed' ? panel('Trip information', '<p>We will add your meeting point, times and contact person here before you travel.</p>') : '';
  return panel('Trip information', `${facts([['Meeting point', i.meetingPoint], ['Pick-up time', i.pickupTime], ['Your contact', i.contactName], ['Phone during the trip', i.contactPhone]])}
    ${i.accommodation ? `<h3 class="h6 mt-4">Where you stay</h3><p class="pre-line">${h(i.accommodation)}</p>` : ''}${i.notes ? `<h3 class="h6 mt-4">Good to know</h3><p class="pre-line">${h(i.notes)}</p>` : ''}`);
};

const show = () => {
  const status = STATUS[trip.status] ? trip.status : 'pending';
  document.title = `${trip.title} | Wild Safari Tours`;
  root.innerHTML = `
    <div class="review-item-head"><h1 tabindex="-1">${h(trip.title)}</h1><span class="badge status-${status}">${STATUS[status][0]}</span></div>
    <p class="form-alert form-alert-info">${statusText()}</p>
    <section class="panel mb-4"><h2 class="h5">Your trip</h2>${facts([
    ['Reference', trip.reference], ['Name', trip.name], ['Dates', trip.startDate ? `${formatDate(trip.startDate)} to ${formatDate(trip.endDate)}` : trip.travelDates || 'To be agreed'], ['Travellers', trip.guests],
    ['Accommodation', ROOMS[trip.roomType] || trip.roomType], ['Optional extras', trip.extras.map((e) => e.name).join(', ')],
    [trip.status === 'pending' ? 'Estimated total' : 'Total', trip.totalPrice && formatCurrency(trip.totalPrice)], ['Special requests', trip.specialRequests],
  ])}
      <div class="button-row">
        ${trip.slug ? `<a class="btn btn-outline" href="/package-detail.html?slug=${encodeURIComponent(trip.slug)}">See the itinerary</a>` : ''}
        <a class="btn btn-outline" target="_blank" rel="noopener" href="${whatsappLink(`Hello, I have a question about my safari. My reference is ${trip.reference}.`)}">Ask on WhatsApp</a>
        ${status === 'completed' ? '<a class="btn btn-primary" href="/reviews.html">Write a review</a>' : ''}
      </div></section>
    ${quoteHtml()}${requestHtml()}${tripInfoHtml()}${travellersHtml()}${askHtml()}
    ${panel('What happened so far', `<ol class="history">${[...trip.history].reverse().map((e) => `<li><strong>${HISTORY[e.type] || 'Updated'}</strong>${e.at ? ` <span class="text-muted">${h(formatDate(e.at))}</span>` : ''}${e.note ? `<br>${h(e.note)}` : ''}</li>`).join('')}</ol>`)}`;
  connect();
};

const load = async () => {
  trip = await callFunction('getTrip', { bookingId, key });
  show();
};

/** Sends one action, then shows the page again as the server now has it. */
const send = (form, fields, data, done) => form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateFields(fields())) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await callFunction('updateTrip', { bookingId, key, ...data() });
    showToast(done, 'success');
    await load();
    root.querySelector('h1').focus();
  } catch (error) {
    const field = { termsAccepted: 'terms', emergencyPhone: 'emergency-phone', startDate: 'change-date', guests: 'change-guests', message: 'change-message' }[error.details?.field];
    if (field) setFieldError(document.getElementById(field), error.message);
    showToast(functionErrorMessage(error), 'error', 10000);
    button.disabled = false;
  }
});

function connect() {
  const byId = (id) => document.getElementById(id);
  const inputs = (form) => () => [...form.querySelectorAll('input, select, textarea')].filter((el) => el.id);
  const add = (id, data, done, fields) => { const form = byId(id); if (form) send(form, fields || inputs(form), data, done); };
  /** A row with details but no name would be lost, and it may hold an allergy. */
  const travellerInputs = () => {
    root.querySelectorAll('.traveller-row').forEach((row, i) => {
      const value = (name) => row.querySelector(`[name="${name}"]`).value.trim();
      const name = row.querySelector('[name="name"]');
      name.id = `traveller-name-${i}`;
      name.setCustomValidity(!value('name') && (value('needs') || value('nationality')) ? 'Add the name of this traveller, or empty the row.' : '');
    });
    return inputs(byId('travellers-form'))();
  };
  add('accept-form', () => ({ action: 'accept_quote', total: trip.quote.total, termsAccepted: byId('terms').checked }), 'Thank you. We will check availability and confirm.');
  add('decline-form', () => ({ action: 'decline_quote', message: byId('decline-message').value }), 'Thank you for telling us.');
  add('change-form', () => ({ action: 'ask_change', message: byId('change-message').value, ...(byId('change-date').value ? { startDate: byId('change-date').value } : {}), ...(byId('change-guests').value ? { guests: Number(byId('change-guests').value) } : {}) }), 'We received your request.');
  add('cancel-form', () => ({ action: 'ask_cancel', message: byId('cancel-message').value }), 'We received your request.');
  add('travellers-form', () => ({
    action: 'save_travellers',
    travellers: {
      people: [...root.querySelectorAll('.traveller-row')].map((row) => Object.fromEntries([...row.querySelectorAll('input, select')].map((el) => [el.name, el.value.trim()]))).filter((p) => p.name),
      emergencyName: byId('emergency-name').value.trim(), emergencyPhone: byId('emergency-phone').value.trim(), arrival: byId('arrival').value.trim(),
    },
  }), 'Travellers saved.', travellerInputs);
}

const problem = (message, signIn) => {
  root.innerHTML = `<h1>Your trip</h1><p role="alert">${h(message)}</p><div class="button-row">${signIn ? `<a class="btn btn-primary" href="${loginUrl()}">Log In</a>` : ''}<a class="btn btn-outline" href="/contact.html">Contact us</a></div>`;
};
let started = false;
onAuthChange(async (user) => {
  if (started) return;
  started = true;
  if (!bookingId) return problem('Open this page with the link we sent you, or log in to see your trips.', !user);
  if (!key && !user) return problem('Please log in to see this trip, or use the private link we sent you.', true);
  try {
    await load();
  } catch (error) {
    problem(error.code === 'functions/not-found' ? error.message : 'We could not load your trip. Please check your connection and try again.');
  }
});
