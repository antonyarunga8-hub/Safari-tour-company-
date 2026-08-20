import { getFirestore, collection, getDocs, addDoc, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';

const hardcodedReviews = [
    { name: 'Sarah Jenkins', rating: 5, date: '2025-10-15', package: 'Serengeti Explorer', text: 'An absolutely incredible experience. The guides were so knowledgeable and we saw the Big Five on our second day. The accommodations were luxurious and perfectly located.', verified: true },
    { name: 'Michael T.', rating: 4, date: '2025-09-22', package: 'Kenya Big Five', text: 'Great tour overall. The Maasai Mara was breathtaking. Only giving 4 stars because one of the camps lacked hot water on the first night, but the wildlife made up for it.', verified: true },
    { name: 'Emma Watson', rating: 5, date: '2025-08-10', package: 'Gorilla Trekking', text: 'Life changing. Coming face to face with a silverback is a moment I will never forget. The trek was tough but 100% worth it.', verified: true },
    { name: 'David & Lisa', rating: 5, date: '2025-07-05', package: 'Zanzibar Retreat', text: 'The perfect end to our honeymoon after our safari. Crystal clear waters and fantastic seafood.', verified: false },
    { name: 'Robert Chen', rating: 5, date: '2025-06-18', package: 'Serengeti Explorer', text: 'Well organized from start to finish. Our guide James was exceptional.', verified: true },
    { name: 'Amanda P.', rating: 3, date: '2025-05-30', package: 'Kenya Big Five', text: 'The wildlife was amazing, but there was a lot of driving between parks. Would recommend flying between destinations if budget allows.', verified: true },
    { name: 'John Smith', rating: 4, date: '2025-04-12', package: 'Gorilla Trekking', text: 'Very good experience. The local community visits added a lot of value.', verified: true },
    { name: 'Claire D.', rating: 5, date: '2025-03-25', package: 'Serengeti Explorer', text: 'Saw the wildebeest migration crossing the river. Words cannot describe it!', verified: true },
    { name: 'Tom H.', rating: 5, date: '2025-02-14', package: 'Zanzibar Retreat', text: 'Beautiful beaches and great culture in Stone Town.', verified: false },
    { name: 'Elena V.', rating: 4, date: '2025-01-08', package: 'Kenya Big Five', text: 'Fabulous trip. Amboseli with elephants and Kilimanjaro in the background is a must-see.', verified: true }
];

let allReviews = [];
let displayedReviews = [];

document.addEventListener('DOMContentLoaded', initReviews);

async function initReviews() {
    setupAuthListener();
    setupFilters();
    setupReviewForm();
    await fetchReviews();
    applyFilters();
}

function setupAuthListener() {
    const auth = getAuth();
    onAuthStateChanged(auth, (user) => {
        const authCheckMsg = document.getElementById('auth-check-msg');
        const reviewForm = document.getElementById('review-form');
        
        if (user) {
            authCheckMsg.classList.add('hidden');
            reviewForm.classList.remove('hidden');
        } else {
            authCheckMsg.classList.remove('hidden');
            reviewForm.classList.add('hidden');
        }
    });

    const loginBtn = document.getElementById('login-to-review-btn');
    if (loginBtn) {
        loginBtn.addEventListener('click', () => {
            const mainAuthBtn = document.getElementById('login-btn');
            if (mainAuthBtn) mainAuthBtn.click();
        });
    }
}

async function fetchReviews() {
    try {
        const db = getFirestore();
        const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'));
        const snapshot = await getDocs(q);
        
        if (!snapshot.empty) {
            allReviews = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    ...data,
                    date: data.createdAt ? new Date(data.createdAt.toMillis()).toISOString().split('T')[0] : 'Recent'
                };
            });
        } else {
            allReviews = [...hardcodedReviews];
        }
    } catch (error) {
        console.warn('Could not fetch reviews, using hardcoded:', error);
        allReviews = [...hardcodedReviews];
    }
}

function renderReviewCard(review) {
    const starsHtml = renderStarRating(review.rating, false);
    const initial = review.name.charAt(0).toUpperCase();
    const bgColor = generateAvatarColor(review.name);
    const verifiedBadge = review.verified ? `<span class="verified-badge" title="Verified Traveler">✓</span>` : '';
    
    return `
        <div class="review-card">
            <div class="review-header">
                <div class="review-avatar" style="background-color: ${bgColor}">${initial}</div>
                <div class="review-meta">
                    <h4>${review.name} ${verifiedBadge}</h4>
                    <span class="review-date">${review.date}</span>
                </div>
            </div>
            <div class="review-rating">${starsHtml}</div>
            <div class="review-package">${review.package}</div>
            <p class="review-text">"${review.text}"</p>
        </div>
    `;
}

function renderReviewsList(reviews) {
    const container = document.getElementById('reviews-list');
    container.innerHTML = reviews.map(r => renderReviewCard(r)).join('');
}

function renderStarRating(rating, interactive) {
    let html = '';
    for (let i = 1; i <= 5; i++) {
        const activeClass = i <= rating ? 'active' : '';
        html += `<span class="star ${activeClass}">★</span>`;
    }
    return html;
}

function generateAvatarColor(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = ['#2D5016', '#CC5500', '#D4A017', '#4A7A2E', '#8B4513'];
    return colors[Math.abs(hash) % colors.length];
}

function setupFilters() {
    document.getElementById('filter-package').addEventListener('change', applyFilters);
    document.getElementById('sort-reviews').addEventListener('change', applyFilters);
}

function applyFilters() {
    const pkgFilter = document.getElementById('filter-package').value;
    const sortVal = document.getElementById('sort-reviews').value;
    
    let filtered = [...allReviews];
    
    if (pkgFilter !== 'all') {
        filtered = filtered.filter(r => r.package === pkgFilter);
    }
    
    if (sortVal === 'newest') {
        filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
    } else if (sortVal === 'highest') {
        filtered.sort((a, b) => b.rating - a.rating);
    } else if (sortVal === 'lowest') {
        filtered.sort((a, b) => a.rating - b.rating);
    }
    
    displayedReviews = filtered;
    renderReviewsList(displayedReviews);
}

function setupReviewForm() {
    const stars = document.querySelectorAll('#review-stars .star');
    const ratingInput = document.getElementById('review-rating-val');
    
    stars.forEach(star => {
        star.addEventListener('click', (e) => {
            const val = parseInt(e.target.dataset.val);
            ratingInput.value = val;
            stars.forEach(s => {
                s.classList.toggle('active', parseInt(s.dataset.val) <= val);
            });
        });
    });

    document.getElementById('review-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const auth = getAuth();
        const user = auth.currentUser;
        if (!user) return;
        
        const btn = e.target.querySelector('button');
        const originalText = btn.textContent;
        btn.textContent = 'Submitting...';
        btn.disabled = true;
        
        const reviewData = {
            name: user.displayName || 'Anonymous',
            rating: parseInt(ratingInput.value),
            package: document.getElementById('review-package').value,
            text: document.getElementById('review-text').value,
            verified: true,
            createdAt: serverTimestamp()
        };
        
        try {
            const db = getFirestore();
            await addDoc(collection(db, 'reviews'), reviewData);
            
            // Add locally to update UI immediately
            reviewData.date = new Date().toISOString().split('T')[0];
            allReviews.unshift(reviewData);
            applyFilters();
            
            e.target.reset();
            ratingInput.value = 5;
            stars.forEach(s => s.classList.add('active'));
            
            // Assuming showToast is globally available from main.js
            if(window.showToast) window.showToast('Review submitted successfully!', 'success');
        } catch (error) {
            console.error('Error submitting review', error);
            if(window.showToast) window.showToast('Failed to submit review.', 'error');
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    });
}
