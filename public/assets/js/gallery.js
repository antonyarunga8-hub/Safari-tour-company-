import { getFirestore, collection, getDocs } from 'firebase/firestore';

const hardcodedImages = [
    { src: 'hero-safari.jpg', title: 'Elephant herd crossing the Serengeti at golden hour', tags: ['wildlife', 'landscape'] },
    { src: 'lion-pride.jpg', title: 'King of the savanna — a majestic lion at sunset', tags: ['wildlife'] },
    { src: 'wildebeest-migration.jpg', title: 'The Great Migration river crossing', tags: ['wildlife', 'landscape'] },
    { src: 'elephant-kilimanjaro.jpg', title: 'African elephant with Mt. Kilimanjaro', tags: ['wildlife', 'landscape'] },
    { src: 'gorilla-trekking.jpg', title: 'Silverback gorilla in Rwanda\\'s misty forests', tags: ['wildlife'] },
    { src: 'zanzibar-beach.jpg', title: 'Crystal waters of Zanzibar', tags: ['landscape'] },
    { src: 'maasai-culture.jpg', title: 'Maasai warriors performing traditional dance', tags: ['culture'] },
    { src: 'sunset-acacia.jpg', title: 'Iconic African sunset with acacia tree', tags: ['landscape'] },
    { src: 'safari-vehicle.jpg', title: 'Game drive on the Serengeti plains', tags: ['safari'] },
    { src: 'lion-pride.jpg', title: 'Lions resting in the afternoon heat', tags: ['wildlife'] },
    { src: 'elephant-kilimanjaro.jpg', title: 'Dawn at Amboseli National Park', tags: ['landscape'] },
    { src: 'maasai-culture.jpg', title: 'Vibrant Maasai beadwork and culture', tags: ['culture'] }
];

let galleryImages = [];
let currentFilter = 'all';
let currentLightboxIndex = 0;
let filteredIndices = [];

document.addEventListener('DOMContentLoaded', initGallery);

async function initGallery() {
    await fetchGalleryImages();
    renderGalleryGrid(galleryImages);
    setupFilters();
    setupLightboxEvents();
}

async function fetchGalleryImages() {
    try {
        const db = getFirestore();
        const galleryCol = collection(db, 'gallery');
        const snapshot = await getDocs(galleryCol);
        
        if (!snapshot.empty) {
            galleryImages = snapshot.docs.map(doc => doc.data());
        } else {
            galleryImages = [...hardcodedImages];
        }
    } catch (error) {
        console.warn('Could not fetch gallery from Firestore, using hardcoded data:', error);
        galleryImages = [...hardcodedImages];
    }
    
    document.getElementById('gallery-loading').classList.add('hidden');
    document.getElementById('gallery-grid').classList.remove('hidden');
}

function renderGalleryGrid(images) {
    const grid = document.getElementById('gallery-grid');
    grid.innerHTML = '';
    
    // Setup observer for lazy loading
    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const img = entry.target;
                img.src = img.dataset.src;
                img.classList.add('loaded');
                obs.unobserve(img);
            }
        });
    });

    images.forEach((img, index) => {
        const card = document.createElement('div');
        card.className = `gallery-item ${img.tags.join(' ')}`;
        card.dataset.index = index;
        card.dataset.tags = img.tags.join(',');
        
        card.innerHTML = `
            <img data-src="./assets/images/${img.src}" alt="${img.title}" class="lazy-load">
            <div class="gallery-overlay">
                <p class="gallery-caption">${img.title}</p>
                <div class="zoom-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                </div>
            </div>
        `;
        
        card.addEventListener('click', () => openLightbox(index));
        grid.appendChild(card);
        
        const imgEl = card.querySelector('img');
        observer.observe(imgEl);
    });
    
    updateFilteredIndices();
}

function setupFilters() {
    const buttons = document.querySelectorAll('.filter-btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            buttons.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            filterByTag(e.target.dataset.filter);
        });
    });
}

function filterByTag(tag) {
    currentFilter = tag;
    const items = document.querySelectorAll('.gallery-item');
    
    items.forEach(item => {
        const tags = item.dataset.tags.split(',');
        if (tag === 'all' || tags.includes(tag)) {
            item.style.display = 'block';
            // Trigger reflow for animation
            void item.offsetWidth;
            item.style.opacity = '1';
            item.style.transform = 'scale(1)';
        } else {
            item.style.opacity = '0';
            item.style.transform = 'scale(0.8)';
            setTimeout(() => {
                if (currentFilter === tag || (!tags.includes(currentFilter) && currentFilter !== 'all')) {
                    item.style.display = 'none';
                }
            }, 300);
        }
    });
    
    updateFilteredIndices();
}

function updateFilteredIndices() {
    filteredIndices = [];
    galleryImages.forEach((img, index) => {
        if (currentFilter === 'all' || img.tags.includes(currentFilter)) {
            filteredIndices.push(index);
        }
    });
}

function openLightbox(index) {
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    
    currentLightboxIndex = index;
    const imgData = galleryImages[index];
    
    lightboxImg.src = `./assets/images/${imgData.src}`;
    lightboxCaption.textContent = imgData.title;
    
    updateLightboxCounter();
    lightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeLightbox() {
    document.getElementById('lightbox').classList.add('hidden');
    document.body.style.overflow = '';
}

function nextImage() {
    if (filteredIndices.length === 0) return;
    
    let currentIndexInFiltered = filteredIndices.indexOf(currentLightboxIndex);
    if (currentIndexInFiltered === -1) currentIndexInFiltered = 0;
    
    const nextIndexInFiltered = (currentIndexInFiltered + 1) % filteredIndices.length;
    openLightbox(filteredIndices[nextIndexInFiltered]);
}

function prevImage() {
    if (filteredIndices.length === 0) return;
    
    let currentIndexInFiltered = filteredIndices.indexOf(currentLightboxIndex);
    if (currentIndexInFiltered === -1) currentIndexInFiltered = 0;
    
    const prevIndexInFiltered = (currentIndexInFiltered - 1 + filteredIndices.length) % filteredIndices.length;
    openLightbox(filteredIndices[prevIndexInFiltered]);
}

function updateLightboxCounter() {
    let currentIndexInFiltered = filteredIndices.indexOf(currentLightboxIndex);
    document.getElementById('lightbox-current').textContent = currentIndexInFiltered + 1;
    document.getElementById('lightbox-total').textContent = filteredIndices.length;
}

function setupLightboxEvents() {
    document.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
    document.querySelector('.lightbox-next').addEventListener('click', (e) => { e.stopPropagation(); nextImage(); });
    document.querySelector('.lightbox-prev').addEventListener('click', (e) => { e.stopPropagation(); prevImage(); });
    
    document.getElementById('lightbox').addEventListener('click', (e) => {
        if (e.target.id === 'lightbox') closeLightbox();
    });
    
    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        if (document.getElementById('lightbox').classList.contains('hidden')) return;
        
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowRight') nextImage();
        if (e.key === 'ArrowLeft') prevImage();
    });
    
    // Touch/swipe support
    let touchStartX = 0;
    let touchEndX = 0;
    
    const lightbox = document.getElementById('lightbox');
    lightbox.addEventListener('touchstart', e => {
        touchStartX = e.changedTouches[0].screenX;
    }, {passive: true});
    
    lightbox.addEventListener('touchend', e => {
        touchEndX = e.changedTouches[0].screenX;
        handleSwipe();
    }, {passive: true});
    
    function handleSwipe() {
        if (touchEndX < touchStartX - 50) nextImage();
        if (touchEndX > touchStartX + 50) prevImage();
    }
}
