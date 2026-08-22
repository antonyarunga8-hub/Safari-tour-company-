const initGallery = () => {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;

  const filterBtns = document.querySelectorAll('[data-filter]');
  const items = document.querySelectorAll('.gallery-item');
  const lightbox = document.getElementById('lightbox');
  
  if (lightbox) {
    const lightboxImg = lightbox.querySelector('.lightbox-img');
    const lightboxClose = lightbox.querySelector('.lightbox-close');
    const lightboxPrev = lightbox.querySelector('.lightbox-prev');
    const lightboxNext = lightbox.querySelector('.lightbox-next');
    const lightboxCaption = lightbox.querySelector('.lightbox-caption') || lightbox.querySelector('.gallery-caption');
    
    let currentIndex = 0;
    let visibleItems = Array.from(items);

    // Filters
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const filter = btn.getAttribute('data-filter');
        
        visibleItems = [];
        items.forEach(item => {
          const tags = item.getAttribute('data-tags') || '';
          if (filter === 'all' || tags.toLowerCase().includes(filter.toLowerCase())) {
            item.style.display = 'block';
            visibleItems.push(item);
          } else {
            item.style.display = 'none';
          }
        });
      });
    });

    // Lightbox
    const showLightbox = (index) => {
      currentIndex = index;
      const item = visibleItems[currentIndex];
      const img = item.querySelector('img');
      const caption = item.querySelector('.gallery-caption');
      
      lightboxImg.src = img.src || img.getAttribute('data-src');
      if (lightboxCaption && caption) {
        lightboxCaption.textContent = caption.textContent;
      }
      lightbox.classList.add('show');
    };

    items.forEach((item) => {
      item.addEventListener('click', () => {
        if (item.style.display !== 'none') {
          const index = visibleItems.indexOf(item);
          showLightbox(index);
        }
      });
    });

    if (lightboxClose) {
      lightboxClose.addEventListener('click', () => {
        lightbox.classList.remove('show');
      });
    }

    if (lightboxPrev) {
      lightboxPrev.addEventListener('click', (e) => {
        e.stopPropagation();
        currentIndex = (currentIndex - 1 + visibleItems.length) % visibleItems.length;
        showLightbox(currentIndex);
      });
    }

    if (lightboxNext) {
      lightboxNext.addEventListener('click', (e) => {
        e.stopPropagation();
        currentIndex = (currentIndex + 1) % visibleItems.length;
        showLightbox(currentIndex);
      });
    }

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('show')) return;
      if (e.key === 'Escape') lightbox.classList.remove('show');
      if (e.key === 'ArrowLeft' && lightboxPrev) lightboxPrev.click();
      if (e.key === 'ArrowRight' && lightboxNext) lightboxNext.click();
    });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGallery);
} else {
  initGallery();
}
