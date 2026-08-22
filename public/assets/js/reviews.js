import { renderStars } from './packages.js';
import { db, auth } from './firebase-config.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { showToast, formatDate } from './main.js';

const fallbackReviews = [
  { id: 1, name: 'Munawar Khalid', date: '2026-02-18T16:45:00Z', rating: 5, comment: 'The Great Migration spectacle across the Mara River was unforgettable. Our photographer guide positioned us in the perfect spots. Exceptional service and luxury lodges throughout.', package: 'great-migration' },
  { id: 2, name: 'Marvin Kichamu', date: '2026-02-10T11:20:00Z', rating: 5, comment: 'The elephant herds in Amboseli were magnificent with Kilimanjaro in the backdrop. Professional team, top-notch 4x4 land cruisers, and world-class hospitality from start to finish.', package: 'amboseli-elephant' },
  { id: 3, name: 'Rose Kadembeki', date: '2026-02-05T10:00:00Z', rating: 5, comment: 'An absolutely incredible experience. The guides were so knowledgeable and the wildlife viewing in the Serengeti was out of this world. Highly recommend!', package: 'serengeti-explorer' },
  { id: 4, name: 'Maureen Ambasa', date: '2026-01-24T14:30:00Z', rating: 5, comment: 'Great trip overall. The accommodations were luxurious and the food was amazing. We saw the Big 5 on our second day in Masai Mara!', package: 'kenya-big-five' },
  { id: 5, name: 'Jeremy Okutoyi', date: '2026-01-15T09:15:00Z', rating: 5, comment: 'Seeing the mountain gorillas in Rwanda was a life-changing experience. Wild Safari Tours organized every detail to perfection.', package: 'gorilla-trekking' },
  { id: 6, name: 'Rose Kadembeki', date: '2025-12-05T13:10:00Z', rating: 5, comment: 'The Zanzibar Beach and Serengeti combo was the perfect honeymoon getaway. Seamless transfers and pristine beaches.', package: 'zanzibar-combo' },
  { id: 7, name: 'Jeremy Okutoyi', date: '2025-11-18T08:55:00Z', rating: 5, comment: 'Well organized and deeply respectful of local wildlife and Maasai communities. Will definitely travel with them again.', package: 'kenya-big-five' },
  { id: 8, name: 'Munawar Khalid', date: '2025-10-22T15:40:00Z', rating: 5, comment: 'Our guide made this journey extraordinary. They spotted cheetahs and leopards we would never have seen on our own.', package: 'serengeti-explorer' },
  { id: 9, name: 'Marvin Kichamu', date: '2025-09-30T10:25:00Z', rating: 5, comment: 'A transformative safari trip. Golden monkeys and mountain gorillas in Rwanda exceeded all expectations.', package: 'gorilla-trekking' },
  { id: 10, name: 'Maureen Ambasa', date: '2025-08-11T12:00:00Z', rating: 5, comment: 'Flawless execution from booking to departure. Warmest hospitality and world-class game drives.', package: 'great-migration' }
];

const initReviews = () => {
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
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initReviews);
} else {
  initReviews();
}
