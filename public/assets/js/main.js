/**
 * Main application scripts and utilities for Wild Safari Tours.
 * Handles UI interactions, animations, and common utility functions.
 */

import { initAuthUI } from './auth.js';

/* =========================================================
   UTILITY FUNCTIONS
   ========================================================= */

/**
 * Debounce function to limit the rate at which a function fires
 */
export const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Throttle function to limit execution rate
 */
export const throttle = (func, limit) => {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
};

/**
 * Format currency amounts
 */
export const formatCurrency = (amount, currency = 'USD') => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0
  }).format(amount);
};

/**
 * Format dates
 */
export const formatDate = (dateString) => {
  const options = { year: 'numeric', month: 'long', day: 'numeric' };
  return new Date(dateString).toLocaleDateString(undefined, options);
};

/**
 * Truncate text with ellipsis
 */
export const truncateText = (text, maxLength = 100) => {
  if (!text || text.length <= maxLength) return text;
  return text.substr(0, maxLength) + '...';
};

/* =========================================================
   UI COMPONENTS & HELPERS
   ========================================================= */

/**
 * Toast Notification System
 * @param {string} message - Message to display
 * @param {string} type - 'success', 'error', 'info', 'warning'
 * @param {number} duration - Display time in ms
 */
export const showToast = (message, type = 'info', duration = 3000) => {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  // Choose icon based on type
  let iconPath = '';
  if (type === 'success') iconPath = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>';
  else if (type === 'error') iconPath = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>';
  else iconPath = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>';

  toast.innerHTML = `
    <svg class="toast-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">${iconPath}</svg>
    <div class="toast-content">
      <div class="toast-message">${message}</div>
    </div>
    <button class="toast-close">&times;</button>
  `;

  container.appendChild(toast);
  
  // Animate in
  setTimeout(() => toast.classList.add('show'), 10);
  
  // Setup close events
  const closeBtn = toast.querySelector('.toast-close');
  const hideToast = () => {
    toast.classList.remove('show');
    toast.classList.add('hide');
    setTimeout(() => toast.remove(), 500); // Wait for transition
  };
  
  closeBtn.addEventListener('click', hideToast);
  setTimeout(hideToast, duration);
};

/**
 * Loading state helpers
 */
export const showLoading = (containerEl) => {
  containerEl.classList.add('relative');
  const overlay = document.createElement('div');
  overlay.className = 'absolute inset-0 bg-white/80 dark:bg-black/80 flex items-center justify-center z-10 loader-overlay rounded-lg';
  overlay.innerHTML = '<div class="loader-spinner"></div>';
  containerEl.appendChild(overlay);
};

export const hideLoading = (containerEl) => {
  const overlay = containerEl.querySelector('.loader-overlay');
  if (overlay) overlay.remove();
};

/**
 * Counter Animation for stats
 */
export const animateCounter = (element, target, duration = 2000) => {
  let startTimestamp = null;
  const startValue = parseInt(element.textContent || 0, 10);
  
  const step = (timestamp) => {
    if (!startTimestamp) startTimestamp = timestamp;
    const progress = Math.min((timestamp - startTimestamp) / duration, 1);
    
    // Easing out quart
    const easeOut = 1 - Math.pow(1 - progress, 4);
    
    element.textContent = Math.floor(easeOut * (target - startValue) + startValue);
    
    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      element.textContent = target; // Ensure exact final value
    }
  };
  window.requestAnimationFrame(step);
};

/* =========================================================
   INITIALIZATION
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  
  // 1. Mobile Navigation Toggle
  const hamburger = document.querySelector('.hamburger');
  const navDrawer = document.querySelector('.nav-drawer');
  const navOverlay = document.querySelector('.nav-overlay');
  
  if (hamburger && navDrawer) {
    const toggleNav = () => {
      hamburger.classList.toggle('active');
      navDrawer.classList.toggle('open');
      navOverlay.classList.toggle('open');
      document.body.style.overflow = navDrawer.classList.contains('open') ? 'hidden' : '';
    };
    
    hamburger.addEventListener('click', toggleNav);
    navOverlay?.addEventListener('click', toggleNav);
    
    // Close on link click
    navDrawer.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', toggleNav);
    });
  }

  // 2. Sticky Navigation
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    const handleScroll = throttle(() => {
      if (window.scrollY > 50) {
        navbar.classList.add('scrolled');
      } else {
        navbar.classList.remove('scrolled');
      }
    }, 100);
    window.addEventListener('scroll', handleScroll);
    handleScroll(); // Check initial state
  }

  // 3. Active Nav Link
  const currentPath = window.location.pathname;
  document.querySelectorAll('.nav-link').forEach(link => {
    const linkPath = new URL(link.href).pathname;
    if (linkPath === currentPath || (currentPath === '/' && linkPath.includes('index'))) {
      link.classList.add('active');
    }
  });

  // 4. Dark Mode Toggle
  const themeToggles = document.querySelectorAll('.theme-toggle');
  
  // Check local storage or system preference
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const savedTheme = localStorage.getItem('theme');
  
  if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }

  themeToggles.forEach(toggle => {
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      const currentTheme = document.documentElement.getAttribute('data-theme');
      const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
      
      if (newTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'light');
      }
    });
  });

  // 5. Scroll Animations (Intersection Observer)
  const animElements = document.querySelectorAll('.animate-on-scroll');
  if ('IntersectionObserver' in window && animElements.length > 0) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('animated');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    
    animElements.forEach(el => observer.observe(el));
  } else {
    // Fallback for older browsers
    animElements.forEach(el => el.classList.add('animated'));
  }

  // 6. Init Auth UI Listeners
  initAuthUI();
  
  // 7. Remove page loader if present
  const pageLoader = document.querySelector('.page-loader');
  if (pageLoader) {
    setTimeout(() => {
      pageLoader.classList.add('hidden');
      setTimeout(() => pageLoader.remove(), 500);
    }, 300); // small delay to ensure rendering
  }

  // 8. Lazy loading images
  const lazyImages = document.querySelectorAll('img[data-src]');
  if ('IntersectionObserver' in window && lazyImages.length > 0) {
    const imgObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          img.src = img.dataset.src;
          img.removeAttribute('data-src');
          imgObserver.unobserve(img);
        }
      });
    });
    lazyImages.forEach(img => imgObserver.observe(img));
  }
});
