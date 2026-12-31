/** Questions, team profiles and offers from the staff portal. Built-in content stays when there are none. */
import { fetchPublishedList } from './cms.js';
import { fetchReviews } from './data.js';
import { isPreview } from './preview.js';
import { escapeHtml, formatDate, imageAttrs, renderStars, safeImageUrl } from './ui.js';

const byId = (id) => document.getElementById(id);
const paragraphs = (text) => escapeHtml(text).split(/\n\s*\n/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
const TOPICS = { booking: 'Booking', payment: 'Payment', travel: 'Before You Travel', safari: 'On Safari', other: 'Other Questions' };
/** Nairobi's date, because offers start and end there. */
const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);

const showFaqs = async (box) => {
  const faqs = await fetchPublishedList('faqs');
  if (!faqs.length) return;
  const item = (f) => `<details class="itinerary-item"><summary>${escapeHtml(f.question)}</summary>${paragraphs(f.answer)}</details>`;
  box.innerHTML = box.hasAttribute('data-topics')
    ? Object.entries(TOPICS).map(([id, title]) => [title, faqs.filter((f) => (f.topic || 'other') === id)]).filter(([, list]) => list.length)
      .map(([title, list]) => `<h2>${title}</h2>${list.map(item).join('')}`).join('')
    : faqs.slice(0, 5).map(item).join('');
};

const showTeam = async (box) => {
  const people = await fetchPublishedList('teamProfiles');
  if (!people.length) return;
  const facts = (label, list) => (list?.length ? `<p class="text-sm"><strong>${label}:</strong> ${escapeHtml(list.join(', '))}</p>` : '');
  box.innerHTML = people.map((p) => `
    <div class="card">
      ${safeImageUrl(p.photo) ? `<div class="card-img-wrapper"><img ${imageAttrs(p.photo, '(min-width: 1024px) 400px, 100vw')} alt="${escapeHtml(p.name)}" class="card-img" loading="lazy"></div>` : ''}
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(p.name)}</h3>
        <p class="text-muted">${escapeHtml(p.jobTitle || (p.kind === 'guide' ? 'Guide' : ''))}</p>
        ${p.bio ? paragraphs(p.bio) : ''}${facts('Languages', p.languages)}${facts('Knows best', p.specialities)}
      </div>
    </div>`).join('');
};

const showOffers = async (box) => {
  const running = (o) => (!o.startDate || o.startDate <= today()) && (!o.endDate || o.endDate >= today());
  const offers = (await fetchPublishedList('offers')).filter((o) => isPreview || running(o)).slice(0, 3);
  if (!offers.length) return;
  box.innerHTML = offers.map((o) => `
    <article class="card">
      ${safeImageUrl(o.image) ? `<div class="card-img-wrapper"><img ${imageAttrs(o.image, '(min-width: 1024px) 400px, 100vw')} alt="" class="card-img" loading="lazy"></div>` : ''}
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(o.title)}</h3>
        <p>${escapeHtml(o.summary)}</p>
        ${o.endDate ? `<p class="text-sm"><strong>Until ${escapeHtml(formatDate(o.endDate))}</strong></p>` : ''}
        ${o.terms ? `<details class="text-sm"><summary>Conditions</summary>${paragraphs(o.terms)}</details>` : ''}
        <div class="card-footer"><a class="btn btn-primary" href="${o.packageId ? `/package-detail.html?slug=${encodeURIComponent(o.packageId)}` : '/contact.html?subject=booking'}" aria-label="${o.packageId ? 'See the safari' : 'Ask about this offer'}: ${escapeHtml(o.title)}">${o.packageId ? 'See the Safari' : 'Ask About It'}</a></div>
      </div>
    </article>`).join('');
  byId('offers-section').classList.remove('hidden');
};

const showReviews = async (box) => {
  const reviews = await fetchReviews({ max: 3 });
  if (!reviews.length) return;
  box.innerHTML = reviews.map((r) => `
    <article class="card review-card">
      ${renderStars(r.rating)}
      <p>${escapeHtml(r.comment)}</p>
      <strong>${escapeHtml(r.name)}</strong>
      ${r.verifiedBooking ? '<p class="text-muted text-sm">Travelled with us</p>' : ''}
    </article>`).join('');
  byId('guest-reviews').classList.remove('hidden');
};

[['guest-reviews-list', showReviews], ['faq-list', showFaqs], ['team-grid', showTeam], ['offers-grid', showOffers]].forEach(([id, show]) => {
  const box = byId(id);
  if (box) show(box).catch((error) => console.warn('Showing the original content:', error.message));
});
