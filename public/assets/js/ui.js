/** Small helpers shared by every page. No Firebase and no page-specific code here. */

export const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Allows site paths and https images only, so stored data cannot inject other URL types. */
export const safeImageUrl = (value) => {
  const url = String(value ?? '').trim();
  return /^https:\/\//i.test(url) || /^\/(?!\/)/.test(url) ? url : '';
};

export const debounce = (func, wait) => {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

export const throttle = (func, limit) => {
  let waiting = false;
  return (...args) => {
    if (waiting) return;
    func(...args);
    waiting = true;
    setTimeout(() => { waiting = false; }, limit);
  };
};

export const formatCurrency = (amount, currency = 'USD') => new Intl.NumberFormat('en-US', {
  style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
}).format(amount);

/** Accepts a Firestore Timestamp, a Date or a date string. Plain dates are not shifted by time zone. */
export const formatDate = (value) => {
  if (!value) return '';
  const plain = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = value.toDate ? value.toDate() : new Date(plain ? `${value}T00:00:00Z` : value);
  if (isNaN(date)) return '';
  return date.toLocaleDateString('en-GB', {
    year: 'numeric', month: 'long', day: 'numeric', ...(plain ? { timeZone: 'UTC' } : {}),
  });
};

export const truncateText = (text, maxLength) => (text.length <= maxLength ? text : `${text.slice(0, maxLength)}...`);

export const renderStars = (rating) => {
  const full = Math.round(Number(rating) || 0);
  const stars = [1, 2, 3, 4, 5]
    .map((n) => `<span class="${n <= full ? 'star-filled' : 'star-empty'}">★</span>`).join('');
  return `<span class="stars" role="img" aria-label="${Number(rating) || 0} out of 5 stars">${stars}</span>`;
};

const IMAGE_SET = /^\/assets\/images\/([a-z-]+)\.jpg$/;
/** Built-in photos have WebP copies at two widths; other images are used as they are. */
export const imageAttrs = (src, sizes) => {
  const url = safeImageUrl(src);
  const match = url.match(IMAGE_SET);
  const srcset = match
    ? ` srcset="/assets/images/${match[1]}-640.webp 640w, /assets/images/${match[1]}-1280.webp 1280w" sizes="${sizes}"`
    : '';
  return `src="${escapeHtml(url)}"${srcset}`;
};

export const showToast = (message, type = 'info', duration = 6000) => {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = { success: '✅', error: '❌', warning: '⚠️' };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', type === 'error' || type === 'warning' ? 'alert' : 'status');
  toast.innerHTML = `
    <div class="toast-icon" aria-hidden="true">${icons[type] || 'ℹ️'}</div>
    <div class="toast-content"><div class="toast-message"></div></div>
    <button type="button" class="toast-close" aria-label="Dismiss">&times;</button>`;
  toast.querySelector('.toast-message').textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));

  const dismiss = () => {
    toast.classList.replace('show', 'hide');
    setTimeout(() => toast.remove(), 300);
  };
  toast.querySelector('.toast-close').addEventListener('click', dismiss);
  if (duration > 0) setTimeout(dismiss, duration);
};

/** Shows a problem next to its field and links the two for screen readers. */
export const setFieldError = (input, message) => {
  if (!input) return;
  const id = `${input.id}-error`;
  let note = document.getElementById(id);
  input.classList.toggle('is-invalid', Boolean(message));
  if (!message) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    note?.remove();
    return;
  }
  if (!note) {
    note = document.createElement('div');
    note.id = id;
    note.className = 'field-error';
    (input.closest('.form-group') || input.parentElement).appendChild(note);
  }
  note.textContent = message;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', id);
};

/** Checks every field with the browser's own rules. Returns true when all are valid. */
export const validateFields = (fields) => {
  let first = null;
  fields.forEach((input) => {
    const blank = input.required && input.type !== 'checkbox' && !input.value.trim();
    const message = blank ? 'Please fill in this field.' : input.validationMessage;
    setFieldError(input, message);
    if (message && !first) first = input;
  });
  first?.focus();
  return !first;
};

/** Keeps focus inside an open dialog, closes on Escape, and returns focus afterwards. */
export const openDialog = (dialog, onClose) => {
  const previous = document.activeElement;
  const focusable = () => [...dialog.querySelectorAll('a[href], button, input, select, textarea')]
    .filter((el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0);
  const onKey = (event) => {
    if (event.key === 'Escape') close();
    if (event.key !== 'Tab') return;
    const items = focusable();
    if (!items.length) return;
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === items[0]) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      items[0].focus();
    }
  };
  const close = () => {
    dialog.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    previous?.focus?.();
    onClose?.();
  };
  dialog.classList.add('show');
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  return close;
};
