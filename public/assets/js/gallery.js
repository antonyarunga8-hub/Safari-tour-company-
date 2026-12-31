import { escapeHtml, imageAttrs, openDialog } from './ui.js';
import { fetchGallery } from './data.js';

const initGallery = async () => {
  const grid = document.getElementById('gallery-grid');
  const lightbox = document.getElementById('lightbox');
  const image = lightbox.querySelector('.lightbox-img');
  const caption = lightbox.querySelector('.lightbox-caption');
  const filters = [...document.querySelectorAll('[data-filter]')];

  let items = [...grid.querySelectorAll('.gallery-item')];
  let visible = items;
  let index = 0;

  const show = (target) => {
    index = (target + visible.length) % visible.length;
    const photo = visible[index].querySelector('img');
    image.src = photo.getAttribute('src');
    image.alt = photo.alt;
    caption.textContent = visible[index].querySelector('.gallery-caption').textContent;
  };

  filters.forEach((button) => button.addEventListener('click', () => {
    const { filter } = button.dataset;
    filters.forEach((b) => {
      const active = b === button;
      b.classList.toggle('btn-primary', active);
      b.classList.toggle('btn-outline', !active);
      b.setAttribute('aria-pressed', String(active));
    });
    visible = items.filter((item) => filter === 'all' || item.dataset.tags.toLowerCase().split(' ').includes(filter));
    items.forEach((item) => item.classList.toggle('hidden', !visible.includes(item)));
    document.getElementById('gallery-empty').classList.toggle('hidden', visible.length > 0);
  }));

  const onArrow = (e) => {
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  };
  let close = () => {};
  grid.addEventListener('click', (event) => {
    const item = event.target.closest('.gallery-item');
    if (!item) return;
    show(visible.indexOf(item));
    close = openDialog(lightbox, () => document.removeEventListener('keydown', onArrow));
    document.addEventListener('keydown', onArrow);
    lightbox.querySelector('.lightbox-close').focus();
  });
  lightbox.querySelector('.lightbox-close').addEventListener('click', () => close());
  lightbox.querySelector('.modal-backdrop').addEventListener('click', () => close());
  lightbox.querySelector('.lightbox-prev').addEventListener('click', () => show(index - 1));
  lightbox.querySelector('.lightbox-next').addEventListener('click', () => show(index + 1));

  // The page ships with built-in photos; the managed gallery replaces them when it has any.
  try {
    const photos = await fetchGallery();
    if (photos.length) {
      grid.innerHTML = photos.map((p) => `
        <button type="button" class="gallery-item" data-tags="${escapeHtml(p.tags.join(' '))}">
          <img ${imageAttrs(p.url, '(min-width: 768px) 33vw, 100vw')} alt="${escapeHtml(p.alt)}" class="gallery-img" loading="lazy">
          <span class="gallery-overlay"><span class="gallery-caption">${escapeHtml(p.caption)}${p.credit ? ` (photo: ${escapeHtml(p.credit)})` : ''}</span></span>
        </button>`).join('');
      items = [...grid.querySelectorAll('.gallery-item')];
      filters.find((b) => b.getAttribute('aria-pressed') === 'true').click();
    }
  } catch (error) {
    console.warn('Showing the built-in gallery:', error.message);
  }
};

initGallery();
