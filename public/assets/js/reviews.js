import { auth, db } from './firebase-config.js';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { escapeHtml, formatDate, renderStars, setFieldError, showToast, validateFields } from './ui.js';
import { fetchPackages, fetchReviews } from './data.js';
import { loginUrl } from './auth.js';

// Testimonials supplied with the site. Shown only until the first review is approved,
// and never counted into an average.
const siteTestimonials = [
  { id: 1, name: 'Munawar Khalid', createdAt: '2026-02-18T16:45:00Z', rating: 5, comment: 'The Great Migration spectacle across the Mara River was unforgettable. Our photographer guide positioned us in the perfect spots. Exceptional service and luxury lodges throughout.', packageId: 'package-great-migration' },
  { id: 2, name: 'Marvin Kichamu', createdAt: '2026-02-10T11:20:00Z', rating: 5, comment: 'The elephant herds in Amboseli were magnificent with Kilimanjaro in the backdrop. Professional team, top-notch 4x4 land cruisers, and world-class hospitality from start to finish.', packageId: 'package-amboseli-elephant' },
  { id: 3, name: 'Rose Kadembeki', createdAt: '2026-02-05T10:00:00Z', rating: 5, comment: 'An absolutely incredible experience. The guides were so knowledgeable and the wildlife viewing in the Serengeti was out of this world. Highly recommend!', packageId: 'package-serengeti-explorer' },
  { id: 4, name: 'Maureen Ambasa', createdAt: '2026-01-24T14:30:00Z', rating: 5, comment: 'Great trip overall. The accommodations were luxurious and the food was amazing. We saw the Big 5 on our second day in Masai Mara!', packageId: 'package-kenya-big-five' },
  { id: 5, name: 'Jeremy Okutoyi', createdAt: '2026-01-15T09:15:00Z', rating: 5, comment: 'Seeing the mountain gorillas in Rwanda was a life-changing experience. Wild Safari Tours organized every detail to perfection.', packageId: 'package-gorilla-trekking' },
  { id: 6, name: 'Rose Kadembeki', createdAt: '2025-12-05T13:10:00Z', rating: 5, comment: 'The Zanzibar Beach and Serengeti combo was the perfect honeymoon getaway. Seamless transfers and pristine beaches.', packageId: 'package-zanzibar-combo' },
  { id: 7, name: 'Jeremy Okutoyi', createdAt: '2025-11-18T08:55:00Z', rating: 5, comment: 'Well organized and deeply respectful of local wildlife and Maasai communities. Will definitely travel with them again.', packageId: 'package-kenya-big-five' },
  { id: 8, name: 'Munawar Khalid', createdAt: '2025-10-22T15:40:00Z', rating: 5, comment: 'Our guide made this journey extraordinary. They spotted cheetahs and leopards we would never have seen on our own.', packageId: 'package-serengeti-explorer' },
  { id: 9, name: 'Marvin Kichamu', createdAt: '2025-09-30T10:25:00Z', rating: 5, comment: 'A transformative safari trip. Golden monkeys and mountain gorillas in Rwanda exceeded all expectations.', packageId: 'package-gorilla-trekking' },
  { id: 10, name: 'Maureen Ambasa', createdAt: '2025-08-11T12:00:00Z', rating: 5, comment: 'Flawless execution from booking to departure. Warmest hospitality and world-class game drives.', packageId: 'package-great-migration' }
];

const SORTS = {
  newest: (a, b) => b.time - a.time,
  oldest: (a, b) => a.time - b.time,
  highest: (a, b) => b.rating - a.rating,
  lowest: (a, b) => a.rating - b.rating,
};

const withTime = (review) => ({
  ...review, time: review.createdAt?.toMillis ? review.createdAt.toMillis() : Date.parse(review.createdAt) || 0,
});

const initReviews = async () => {
  const byId = (id) => document.getElementById(id);
  const list = byId('reviews-list');
  const filter = byId('filter-package');
  const sort = byId('sort-reviews');
  const form = byId('write-review-form');
  const formBox = byId('review-form-container');
  const writeButton = byId('write-review-btn');

  const [packages, live] = await Promise.all([fetchPackages(), fetchReviews().catch(() => [])]);
  const titles = new Map(packages.map((p) => [p.id, p.title]));
  const options = packages.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`).join('');
  filter.insertAdjacentHTML('beforeend', options);
  byId('review-package').insertAdjacentHTML('beforeend', options);

  const reviews = (live.length ? live : siteTestimonials).map(withTime);
  if (live.length) {
    const average = live.reduce((sum, r) => sum + r.rating, 0) / live.length;
    byId('rating-summary').innerHTML = `
      <div class="rating-average">${average.toFixed(1)} ${renderStars(average)}</div>
      <p class="text-muted">Based on ${live.length} review${live.length === 1 ? '' : 's'}</p>`;
  } else {
    byId('rating-summary').innerHTML = '<p class="text-muted">No ratings have been collected through this site yet. Be the first to write a review.</p>';
  }

  const render = () => {
    const shown = reviews.filter((r) => !filter.value || r.packageId === filter.value).sort(SORTS[sort.value]);
    list.innerHTML = shown.map((r) => `
      <article class="card review-card">
        <div class="review-item-head"><h3 class="review-name">${escapeHtml(r.name)}</h3> ${renderStars(r.rating)}</div>
        <div class="text-muted text-sm">${escapeHtml(formatDate(r.createdAt))}${titles.has(r.packageId) ? ` · ${escapeHtml(titles.get(r.packageId))}` : ''}${r.verifiedBooking ? ' · Travelled with us' : ''}</div>
        <p>${escapeHtml(r.comment)}</p>
      </article>`).join('') || '<p>No reviews found for this selection.</p>';
  };
  filter.addEventListener('change', render);
  sort.addEventListener('change', render);
  render();

  writeButton.addEventListener('click', () => {
    if (!auth.currentUser) {
      window.location.href = loginUrl();
      return;
    }
    const hidden = formBox.classList.toggle('hidden');
    writeButton.setAttribute('aria-expanded', String(!hidden));
    if (!hidden) byId('review-package').focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = auth.currentUser;
    const select = byId('review-package');
    const comment = byId('review-comment');
    const rating = Number(new FormData(form).get('rating'));
    byId('rating-error').classList.toggle('hidden', rating > 0);
    if (!validateFields([select, comment]) || !rating) return;
    if (comment.value.trim().length < 10) {
      setFieldError(comment, 'Please write at least 10 characters.');
      return;
    }
    if (!user) {
      showToast('Please log in to send a review.', 'warning');
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await setDoc(doc(db, 'reviews', `${user.uid}_${select.value}`), {
        userId: user.uid,
        name: (user.displayName || 'Traveler').slice(0, 100),
        packageId: select.value,
        rating,
        comment: comment.value.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      showToast('Thank you. Your review will appear once our team has approved it.', 'success');
      form.reset();
      formBox.classList.add('hidden');
      writeButton.setAttribute('aria-expanded', 'false');
    } catch (error) {
      // The rules allow one review per safari, so a refusal almost always means a repeat.
      showToast(error.code === 'permission-denied'
        ? 'This review was not accepted. You can review each safari once.'
        : 'We could not send your review. Please try again.', 'error');
    } finally {
      button.disabled = false;
    }
  });
};

initReviews();
