import { escapeHtml, formatCurrency, formatDate, imageAttrs, renderStars } from './ui.js';
import { fetchKesRate, fetchPackages, fetchReviews } from './data.js';
import { setMeta } from './cms.js';
import { showShare } from './share.js';
import { SITE, whatsappLink } from './site-config.js';

const params = new URLSearchParams(window.location.search);

/** Keeps the date and group size from the search box all the way to the booking form. */
const detailUrl = (pkg) => {
  const query = new URLSearchParams({ slug: pkg.slug });
  ['date', 'guests'].forEach((key) => { if (params.get(key)) query.set(key, params.get(key)); });
  return `/package-detail.html?${query}`;
};

const ratingHtml = (pkg) => (pkg.reviews > 0 ? `
  <div class="card-rating">${renderStars(pkg.rating)}
    <span class="rating-count">${pkg.rating.toFixed(1)} (${pkg.reviews} review${pkg.reviews === 1 ? '' : 's'})</span>
  </div>` : '');

const kesHtml = (amount, rate) => (rate && amount
  ? `<span class="price-kes">about ${escapeHtml(formatCurrency(Math.round((amount * rate) / 100) * 100, 'KES'))}</span>` : '');

const createCard = (pkg, rate) => `
  <article class="card">
    <div class="card-img-wrapper">
      <img ${imageAttrs(pkg.image, '(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw')} alt="" class="card-img" loading="lazy">
      <span class="card-badge">${pkg.duration} Days</span>
    </div>
    <div class="card-body">
      <div class="card-meta"><span class="card-location"><span aria-hidden="true">📍</span> ${escapeHtml(pkg.destination)}</span></div>
      <h3 class="card-title"><a href="${detailUrl(pkg)}">${escapeHtml(pkg.title)}</a></h3>
      ${ratingHtml(pkg)}
      <div class="card-footer">
        <div>
          <div class="card-price">From ${formatCurrency(pkg.price)} <span class="card-price-unit">/ person</span></div>
          ${kesHtml(pkg.price, rate)}
        </div>
        <a href="${detailUrl(pkg)}" class="btn btn-primary" aria-label="View details of ${escapeHtml(pkg.title)}">View Details</a>
      </div>
    </div>
  </article>`;

const inRange = (value, range) => {
  if (!range) return true;
  if (range.endsWith('+')) return value >= parseInt(range, 10);
  const [min, max] = range.split('-').map(Number);
  return value >= min && value <= max;
};

const SORTS = {
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'duration-asc': (a, b) => a.duration - b.duration,
  'duration-desc': (a, b) => b.duration - a.duration,
  rating: (a, b) => b.rating - a.rating,
};

const initCatalog = async () => {
  const grid = document.getElementById('packages-grid');
  const byId = (id) => document.getElementById(id);
  const controls = {
    q: byId('search-input'), country: byId('filter-destination'), dur: byId('filter-duration'), price: byId('filter-price'), sort: byId('sort-by'),
  };

  // Links from the home page and footer use place names; the country filter only knows countries.
  const dest = (params.get('dest') || params.get('destination') || '').replace(/-/g, ' ');
  if (['kenya', 'tanzania', 'rwanda'].includes(dest)) controls.country.value = dest;
  else if (dest) controls.q.value = dest;
  if (params.get('q')) controls.q.value = params.get('q');
  const duration = params.get('dur') || '';
  if (/^(4|6)-/.test(duration)) controls.dur.value = '4-7';
  else if (/^(8|10)/.test(duration)) controls.dur.value = '8+';
  else if (duration) controls.dur.value = duration;
  ['price', 'sort'].forEach((key) => {
    const value = params.get(key);
    if (value && [...controls[key].options].some((o) => o.value === value)) controls[key].value = value;
  });

  const [packages, rate] = await Promise.all([fetchPackages(), fetchKesRate()]);
  byId('packages-loading').classList.add('hidden');

  const render = () => {
    const q = controls.q.value.trim().toLowerCase();
    const shown = packages
      .filter((p) => !controls.country.value || p.destination.toLowerCase().includes(controls.country.value))
      .filter((p) => inRange(p.duration, controls.dur.value))
      .filter((p) => inRange(p.price, controls.price.value))
      .filter((p) => !q || [p.title, p.destination, ...p.highlights].some((t) => t.toLowerCase().includes(q)))
      .sort(SORTS[controls.sort.value] || (() => 0));
    grid.innerHTML = shown.map((p) => createCard(p, rate)).join('');
    grid.classList.toggle('hidden', shown.length === 0);
    byId('no-results').classList.toggle('hidden', shown.length > 0);
    byId('packages-count').textContent = shown.length;
  };

  Object.values(controls).forEach((el) => el.addEventListener('input', render));
  byId('clear-filters').addEventListener('click', () => {
    ['q', 'country', 'dur', 'price'].forEach((key) => { controls[key].value = ''; });
    render();
    controls.q.focus();
  });
  render();
};

const initFeatured = async () => {
  const [packages, rate] = await Promise.all([fetchPackages(), fetchKesRate()]);
  document.getElementById('featured-packages').innerHTML = packages.slice(0, 6).map((p) => createCard(p, rate)).join('');
};

const describePage = (pkg) => {
  const path = `/package-detail.html?slug=${encodeURIComponent(pkg.slug)}`;
  const url = SITE.url + path;
  const image = new URL(pkg.image, SITE.url).href;
  setMeta({ title: pkg.seoTitle || `${pkg.title} (${pkg.duration} days)`, description: pkg.seoDescription || pkg.description, image: pkg.socialImage || pkg.image, socialTitle: pkg.socialTitle, socialDescription: pkg.socialDescription, path });

  const data = document.createElement('script');
  data.type = 'application/ld+json';
  data.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: pkg.title,
    description: pkg.description,
    image,
    url,
    itinerary: { '@type': 'ItemList', itemListElement: pkg.itinerary.map((d) => ({ '@type': 'ListItem', position: d.day, name: d.title || `Day ${d.day}` })) },
    offers: { '@type': 'Offer', price: pkg.price, priceCurrency: 'USD', url },
    provider: { '@type': 'TravelAgency', name: SITE.name, url: SITE.url },
  });
  document.head.appendChild(data);
};

const list = (items, icon) => items.map((i) => `<li><span aria-hidden="true">${icon}</span> ${escapeHtml(i)}</li>`).join('');

const renderReviews = async (pkg) => {
  const box = document.getElementById('package-reviews');
  try {
    const reviews = await fetchReviews({ packageId: pkg.id, max: 5 });
    box.innerHTML = reviews.length ? reviews.map((r) => `
      <div class="review-item">
        <div class="review-item-head"><strong>${escapeHtml(r.name)}</strong> ${renderStars(r.rating)}</div>
        <div class="text-muted text-sm">${escapeHtml(formatDate(r.createdAt))}${r.verifiedBooking ? ' · Travelled with us' : ''}</div>
        <p>${escapeHtml(r.comment)}</p>
      </div>`).join('') : '<p>No reviews for this safari yet.</p>';
  } catch {
    box.innerHTML = '<p>Reviews could not be loaded right now.</p>';
  }
};

const initDetail = async () => {
  const byId = (id) => document.getElementById(id);
  const slug = params.get('slug') || window.location.pathname.match(/^\/package\/([^/]+)/)?.[1];
  const [packages, rate] = await Promise.all([fetchPackages(), fetchKesRate()]);
  const pkg = packages.find((p) => p.slug === slug || p.id === slug);
  byId('detail-loading').classList.add('hidden');
  if (!pkg) {
    byId('detail-error').classList.remove('hidden');
    document.title = `Safari not found | ${SITE.name}`;
    document.body.classList.remove('has-hero'); // No photo behind the menu here, so it needs its plain style.
    return;
  }

  byId('page-content').classList.remove('hidden');
  describePage(pkg);
  byId('hero-title').textContent = pkg.title;
  byId('hero-location').textContent = pkg.destination;
  byId('hero-rating').innerHTML = ratingHtml(pkg);
  byId('hero-price').textContent = formatCurrency(pkg.price);
  byId('hero-image').outerHTML = `<img id="hero-image" class="page-header-bg" ${imageAttrs(pkg.image, '100vw')} alt="">`;
  byId('package-description').textContent = pkg.description;
  byId('package-highlights').innerHTML = list(pkg.highlights, '✨');
  byId('inclusions-card').classList.toggle('hidden', !pkg.inclusions.length && !pkg.exclusions.length);
  byId('package-inclusions').innerHTML = list(pkg.inclusions, '✓');
  byId('package-exclusions').innerHTML = list(pkg.exclusions, '✕');
  byId('included-column').classList.toggle('hidden', !pkg.inclusions.length);
  byId('excluded-column').classList.toggle('hidden', !pkg.exclusions.length);

  byId('package-itinerary').innerHTML = pkg.itinerary.map((item, i) => (item.title ? `
    <details class="itinerary-item"${i === 0 ? ' open' : ''}>
      <summary>Day ${item.day}: ${escapeHtml(item.title)}</summary><p>${escapeHtml(item.content)}</p>
    </details>` : `<div class="itinerary-item itinerary-plain"><strong>Day ${item.day}</strong><p>${escapeHtml(item.content)}</p></div>`)).join('');
  byId('package-gallery').innerHTML = pkg.images.map((img, i) => `
    <img ${imageAttrs(img, '(min-width: 768px) 400px, 100vw')} alt="${escapeHtml(pkg.title)}, photo ${i + 1}" loading="lazy">`).join('');

  byId('extras-card').classList.toggle('hidden', !pkg.extras.length);
  byId('package-extras').innerHTML = pkg.extras.map((e) => `<li><span aria-hidden="true">＋</span> <span><strong>${escapeHtml(e.name)}</strong>, ${formatCurrency(e.priceUsd)} ${e.per === 'group' ? 'for the group' : 'per person'}${e.description ? `<br>${escapeHtml(e.description)}` : ''}</span></li>`).join('');
  if (pkg.shareable) showShare(byId('share'), 'safari', pkg.slug, pkg.title);
  byId('card-price').textContent = formatCurrency(pkg.price);
  byId('card-price-kes').innerHTML = kesHtml(pkg.price, rate);
  byId('card-duration').textContent = `${pkg.duration} days`;
  byId('whatsapp-ask').href = whatsappLink(`Hello, I have a question about the ${pkg.title} (${pkg.duration} days).`);
  byId('related-grid').innerHTML = packages.filter((p) => p.id !== pkg.id).slice(0, 3).map((p) => createCard(p, rate)).join('');
  renderReviews(pkg);

  const { initBooking } = await import('./booking.js');
  initBooking(pkg, { date: params.get('date'), guests: params.get('guests') });
};

if (document.getElementById('packages-grid')) initCatalog();
if (document.getElementById('featured-packages')) initFeatured();
if (document.getElementById('detail-loading')) initDetail();
