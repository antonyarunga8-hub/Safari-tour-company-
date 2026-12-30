import { auth, db } from './firebase-config.js';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { escapeHtml, formatDate, renderStars, setFieldError, showToast, validateFields } from './ui.js';
import { fetchPackages, fetchReviews } from './data.js';
import { loginUrl } from './auth.js';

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

  const [packages, live] = await Promise.all([fetchPackages(), fetchReviews().catch(() => null)]);
  const titles = new Map(packages.map((p) => [p.id, p.title]));
  const options = packages.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`).join('');
  filter.insertAdjacentHTML('beforeend', options);
  byId('review-package').insertAdjacentHTML('beforeend', options);

  const reviews = (live || []).map(withTime);
  if (reviews.length) {
    const average = live.reduce((sum, r) => sum + r.rating, 0) / live.length;
    byId('rating-summary').innerHTML = `
      <div class="rating-average">${average.toFixed(1)} ${renderStars(average)}</div>
      <p class="text-muted">Based on ${live.length} review${live.length === 1 ? '' : 's'}</p>`;
  } else {
    byId('rating-summary').innerHTML = `<p class="text-muted">${live ? 'No ratings have been collected through this site yet. Be the first to write a review.' : 'Ratings could not be loaded right now.'}</p>`;
  }

  const render = () => {
    const shown = reviews.filter((r) => !filter.value || r.packageId === filter.value).sort(SORTS[sort.value]);
    list.innerHTML = shown.map((r) => `
      <article class="card review-card">
        <div class="review-item-head"><h3 class="review-name">${escapeHtml(r.name)}</h3> ${renderStars(r.rating)}</div>
        <div class="text-muted text-sm">${escapeHtml(formatDate(r.createdAt))}${titles.has(r.packageId) ? ` · ${escapeHtml(titles.get(r.packageId))}` : ''}${r.verifiedBooking ? ' · Travelled with us' : ''}</div>
        <p>${escapeHtml(r.comment)}</p>
      </article>`).join('') || `<p>${live ? (reviews.length ? 'No reviews found for this selection.' : 'No reviews have been published yet.') : 'Reviews could not be loaded right now. Please try again later.'}</p>`;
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
