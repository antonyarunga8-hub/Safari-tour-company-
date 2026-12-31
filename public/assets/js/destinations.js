/** The destinations list and one destination's page. */
import { fetchDestinations, fetchPublished, heroImage, richText, setMeta } from './cms.js';
import { showShare } from './share.js';
import { fetchPackages } from './data.js';
import { escapeHtml, formatCurrency, imageAttrs } from './ui.js';

const params = new URLSearchParams(window.location.search);
const byId = (id) => document.getElementById(id);

const card = ({ href, image, title, meta, text, action }) => `
  <article class="card">
    <div class="card-img-wrapper"><img ${imageAttrs(image, '(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw')} alt="" class="card-img" loading="lazy"></div>
    <div class="card-body">
      <div class="card-meta"><span class="card-location"><span aria-hidden="true">📍</span> ${escapeHtml(meta)}</span></div>
      <h3 class="card-title"><a href="${href}">${escapeHtml(title)}</a></h3>
      <p>${escapeHtml(text)}</p>
      <div class="card-footer"><a href="${href}" class="btn btn-primary" aria-label="${escapeHtml(`${action}: ${title}`)}">${escapeHtml(action)}</a></div>
    </div>
  </article>`;
const packageCard = (p) => card({
  href: `/package-detail.html?slug=${encodeURIComponent(p.slug)}`, image: p.image, title: p.title, meta: p.destination, action: 'View Details',
  text: `${p.duration} days, from ${formatCurrency(p.price)} per person`,
});

const initList = async () => {
  const grid = byId('destinations-grid');
  const destinations = await fetchDestinations().catch(() => []);
  if (destinations.length) {
    grid.innerHTML = destinations.map((d) => card({ href: `/destination.html?slug=${encodeURIComponent(d.id)}`, image: d.heroImage, title: d.name, meta: d.country, text: d.summary, action: 'Explore' })).join('');
    return;
  }
  // Nothing written yet: list the places our safaris really go to.
  const places = new Map();
  (await fetchPackages()).forEach((p) => places.set(p.destination, [...(places.get(p.destination) || []), p]));
  grid.innerHTML = [...places].map(([place, list]) => card({
    href: `/packages.html?q=${encodeURIComponent(place)}`, image: list[0].image, title: place, meta: 'East Africa', action: 'See Safaris',
    text: `${list.length} safari${list.length === 1 ? '' : 's'}: ${list.map((p) => p.title).join(', ')}`,
  })).join('');
};

const initDetail = async () => {
  const showProblem = (message) => { byId('page-status').textContent = message; };
  const slug = params.get('slug');
  let place;
  try {
    place = await fetchPublished('destinations', slug);
  } catch {
    showProblem('This page could not be loaded. Please check your connection and try again.');
    return;
  }
  if (!place) {
    showProblem('We could not find this destination.');
    document.title = 'Destination not found | Wild Safari Tours';
    document.body.classList.remove('has-hero'); // No photo behind the menu here, so it needs its plain style.
    return;
  }
  byId('page-status').remove();
  byId('page-content').classList.remove('hidden');
  heroImage(byId('hero-image'), place.heroImage);
  byId('hero-title').textContent = place.name;
  byId('hero-text').textContent = place.country;
  byId('destination-body').innerHTML = richText(place.body || place.summary);
  byId('destination-highlights').innerHTML = (place.highlights || []).map((h) => `<li><span aria-hidden="true">✨</span> ${escapeHtml(h)}</li>`).join('');
  byId('highlights-card').classList.toggle('hidden', !place.highlights?.length);
  byId('best-time').textContent = place.bestTime || '';
  byId('best-time-card').classList.toggle('hidden', !place.bestTime);
  setMeta({ title: place.seoTitle || `${place.name}, ${place.country}`, description: place.seoDescription || place.summary, image: place.socialImage || place.heroImage, socialTitle: place.socialTitle, socialDescription: place.socialDescription, path: `/destination.html?slug=${encodeURIComponent(place.id)}` });

  if (place.status === 'published') showShare(byId('share'), 'destination', place.id, place.name);

  const word = (place.searchTerm || place.name).toLowerCase();
  const safaris = (await fetchPackages()).filter((p) => JSON.stringify([p.destination, p.title, p.itinerary]).toLowerCase().includes(word));
  byId('destination-packages').innerHTML = safaris.map(packageCard).join('');
  byId('packages-section').classList.toggle('hidden', !safaris.length);
};

if (byId('destinations-grid')) initList();
else initDetail();
