import { renderStars } from './packages.js';
import { db, auth } from './firebase-config.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { showToast, formatDate } from './main.js';

const fallbackReviews = [
  { id: 1, name: 'John Doe', date: '2025-10-15T10:00:00Z', rating: 5, comment: 'Absolutely amazing experience! The guide was extremely knowledgeable.', package: 'masai-mara-migration' },
  { id: 2, name: 'Jane Smith', date: '2025-11-02T14:30:00Z', rating: 4, comment: 'Great trip, beautiful lodges. The food could have been slightly better.', package: 'serengeti-explorer' },
  { id: 3, name: 'Mike Johnson', date: '2025-12-12T09:15:00Z', rating: 5, comment: 'Seeing the gorillas was a dream come true. Highly recommended!', package: 'uganda-gorilla-trek' },
  { id: 4, name: 'Sarah Williams', date: '2026-01-20T16:45:00Z', rating: 5, comment: 'Luxury at its finest in the Kruger. We saw the Big 5 on day one.', package: 'kruger-luxury' },
  { id: 5, name: 'David Brown', date: '2026-02-14T11:20:00Z', rating: 4, comment: 'Very peaceful mokoro rides. A bit too quiet for teenagers maybe.', package: 'okavango-delta' },
  { id: 6, name: 'Emily Davis', date: '2026-03-05T13:10:00Z', rating: 5, comment: 'The elephant herds in Amboseli were magnificent with Kilimanjaro in the back.', package: 'amboseli-elephants' },
  { id: 7, name: 'Tom Wilson', date: '2026-04-18T08:55:00Z', rating: 4, comment: 'Well organized and professional. Safari vehicles were comfortable.', package: 'masai-mara-migration' },
  { id: 8, name: 'Lisa Taylor', date: '2026-05-22T15:40:00Z', rating: 5, comment: 'Our guide made this special. They spotted things we would never have seen.', package: 'serengeti-explorer' },
  { id: 9, name: 'Mark Anderson', date: '2026-06-30T10:25:00Z', rating: 5, comment: 'A life-changing experience. The Batwa cultural visit was also very touching.', package: 'uganda-gorilla-trek' },
  { id: 10, name: 'Anna Thomas', date: '2026-07-11T12:00:00Z', rating: 5, comment: 'Top notch service and incredible wildlife viewing.', package: 'kruger-luxury' }
];

document.addEventListener('DOMContentLoaded', () => {
  const reviewsList = document.getElementById('reviews-list');
  if (!reviewsList) return;

  const pkgFilter = document.getElementById('filter-package');
  const sortFilter = document.getElementById('sort-reviews');
  const writeReviewBtn = document.getElementById('write-review-btn');
  const reviewFormContainer = document.getElementById('review-form-container');
  const reviewForm = document.getElementById('write-review-form');
  
  const createReviewCard = (review) => {
    const initial = review.name.charAt(0).toUpperCase();
    return `
      <div class="review-card">
        <div class="review-header">
          <div class="review-avatar">${initial}</div>
          <div class="review-meta">
            <h4 class="review-name">${review.name}</h4>
            <div class="review-date">${formatDate(review.date)}</div>
          </div>
        </div>
        <div class="review-rating">
          ${renderStars(review.rating)}
        </div>
        <p class="review-comment">${review.comment}</p>
      </div>
    `;
  };

  const renderReviews = (reviews) => {
    if (reviews.length === 0) {
      reviewsList.innerHTML = '<p>No reviews found for this selection.</p>';
      return;
    }
    reviewsList.innerHTML = reviews.map(createReviewCard).join('');
  };

  const applyFilters = () => {
    let filtered = [...fallbackReviews];
    
    if (pkgFilter && pkgFilter.value) {
      filtered = filtered.filter(r => r.package === pkgFilter.value);
    }
    
    if (sortFilter && sortFilter.value) {
      if (sortFilter.value === 'newest') {
        filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
      } else if (sortFilter.value === 'oldest') {
        filtered.sort((a, b) => new Date(a.date) - new Date(b.date));
      } else if (sortFilter.value === 'highest') {
        filtered.sort((a, b) => b.rating - a.rating);
      } else if (sortFilter.value === 'lowest') {
        filtered.sort((a, b) => a.rating - b.rating);
      }
    }
    
    renderReviews(filtered);
  };

  if (pkgFilter) pkgFilter.addEventListener('change', applyFilters);
  if (sortFilter) sortFilter.addEventListener('change', applyFilters);

  // Star Selection logic
  let selectedRating = 0;
  const starSelects = document.querySelectorAll('.star-select');
  starSelects.forEach(star => {
    star.addEventListener('click', () => {
      selectedRating = parseInt(star.getAttribute('data-value'));
      starSelects.forEach(s => {
        if (parseInt(s.getAttribute('data-value')) <= selectedRating) {
          s.classList.add('active');
          s.textContent = '★';
          s.className = 'star-select star-filled';
        } else {
          s.classList.remove('active');
          s.textContent = '★';
          s.className = 'star-select star-empty';
        }
      });
    });
  });

  if (writeReviewBtn && reviewFormContainer) {
    writeReviewBtn.addEventListener('click', () => {
      if (!auth.currentUser) {
        showToast('Please login to write a review', 'warning');
        return;
      }
      reviewFormContainer.classList.toggle('hidden');
    });
  }

  if (reviewForm) {
    reviewForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      if (!auth.currentUser) {
        showToast('You must be logged in to submit a review.', 'error');
        return;
      }
      
      if (selectedRating === 0) {
        showToast('Please select a rating', 'warning');
        return;
      }

      const packageId = document.getElementById('review-package').value;
      const comment = document.getElementById('review-comment').value;

      try {
        await addDoc(collection(db, 'reviews'), {
          userId: auth.currentUser.uid,
          name: auth.currentUser.displayName || 'Anonymous',
          package: packageId,
          rating: selectedRating,
          comment: comment,
          date: serverTimestamp()
        });
        
        showToast('Review submitted successfully!', 'success');
        reviewForm.reset();
        selectedRating = 0;
        starSelects.forEach(s => s.className = 'star-select star-empty');
        reviewFormContainer.classList.add('hidden');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  }

  // Initial render
  applyFilters();
});
