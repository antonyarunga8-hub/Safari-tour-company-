import { initAuthUI } from './auth.js';
import { showToast, throttle, validateFields } from './ui.js';
import { callFunction, functionErrorMessage } from './firebase-config.js';
import { SITE, whatsappLink } from './site-config.js';
import { applyCms } from './cms.js';
import './attribution.js';

export { debounce, throttle, formatCurrency, formatDate, truncateText, showToast } from './ui.js';

// Navigation
const initNav = () => {
  const hamburger = document.querySelector('.hamburger');
  const navDrawer = document.getElementById('nav-drawer');
  const navOverlay = document.getElementById('nav-overlay');
  const navbar = document.querySelector('.navbar');
  const navLinks = document.querySelectorAll('.nav-link');

  if (hamburger && navDrawer && navOverlay) {
    const toggleNav = () => {
      const open = navDrawer.classList.toggle('open');
      hamburger.classList.toggle('active', open);
      navOverlay.classList.toggle('open', open);
      hamburger.setAttribute('aria-expanded', String(open));
      hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) navDrawer.querySelector('a')?.focus();
      else hamburger.focus();
    };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navDrawer.classList.contains('open')) toggleNav();
    });

    hamburger.addEventListener('click', toggleNav);
    navOverlay.addEventListener('click', toggleNav);

    // Close drawer on nav-link click inside drawer
    const drawerLinks = navDrawer.querySelectorAll('.nav-link');
    drawerLinks.forEach(link => {
      link.addEventListener('click', () => {
        if (navDrawer.classList.contains('open')) toggleNav();
      });
    });
  }

  // Sticky nav
  if (navbar) {
    const update = () => navbar.classList.toggle('scrolled', window.scrollY > 50);
    window.addEventListener('scroll', throttle(() => requestAnimationFrame(update), 100));
    window.addEventListener('scrollend', update);
    update();
  }

  const clean = (path) => path.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  const current = clean(window.location.pathname);
  navLinks.forEach((link) => {
    if (clean(new URL(link.href).pathname) !== current) return;
    link.classList.add('active');
    link.setAttribute('aria-current', 'page');
  });
};

// Dark Mode
const initDarkMode = () => {
  const toggleBtn = document.querySelector('#theme-toggle') || document.querySelector('.theme-toggle');
  
  const setTheme = (isDark) => {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
      if (toggleBtn) {
        const sun = toggleBtn.querySelector('.sun-icon');
        const moon = toggleBtn.querySelector('.moon-icon');
        if (sun) sun.style.display = 'block';
        if (moon) moon.style.display = 'none';
      }
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('theme', 'light');
      if (toggleBtn) {
        const sun = toggleBtn.querySelector('.sun-icon');
        const moon = toggleBtn.querySelector('.moon-icon');
        if (sun) sun.style.display = 'none';
        if (moon) moon.style.display = 'block';
      }
    }
  };

  const storedTheme = localStorage.getItem('theme');
  if (storedTheme) {
    setTheme(storedTheme === 'dark');
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(prefersDark);
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      setTheme(!isDark);
    });
  }
};

// Scroll Animations. Content is visible by default; only sections still off screen are hidden to animate in.
const initScrollAnimations = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.classList.replace('will-animate', 'animated');
      if (target.dataset.animation) target.classList.add(target.dataset.animation);
      obs.unobserve(target);
    });
  }, { rootMargin: '0px 0px -50px 0px' });

  document.querySelectorAll('.animate-on-scroll').forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.classList.add('will-animate');
    observer.observe(el);
  });
};

// Counter Animation
export const animateCounter = (element, target, duration = 2000) => {
  let start = 0;
  const increment = target / (duration / 16); // 60fps
  
  const updateCounter = () => {
    start += increment;
    if (start < target) {
      element.textContent = Math.ceil(start);
      requestAnimationFrame(updateCounter);
    } else {
      element.textContent = target;
    }
  };
  
  updateCounter();
};

const initCounters = () => {
  const counters = document.querySelectorAll('[data-count]');
  
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.getAttribute('data-count'), 10);
        if (!isNaN(target) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          animateCounter(el, target);
        }
        obs.unobserve(el);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(c => observer.observe(c));
};

// Lazy Loading
const initLazyLoading = () => {
  const lazyImages = document.querySelectorAll('img[data-src]');
  
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        img.src = img.getAttribute('data-src');
        img.removeAttribute('data-src');
        obs.unobserve(img);
      }
    });
  }, { threshold: 0.1, rootMargin: "0px 0px 200px 0px" });

  lazyImages.forEach(img => observer.observe(img));
};

// Back to Top
const initBackToTop = () => {
  const btn = document.getElementById('back-to-top');
  if (!btn) return;

  window.addEventListener('scroll', throttle(() => {
    if (window.scrollY > 300) {
      btn.classList.add('show');
    } else {
      btn.classList.remove('show');
    }
  }, 200));

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
};

// Search Widget
const initSearchWidget = () => {
  const form = document.getElementById('search-widget');
  if (!form) return;
  const date = document.getElementById('travel-date');
  if (date) date.min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    new FormData(form).forEach((value, key) => { if (value) params.set(key, value); });
    window.location.href = `/packages.html?${params}`;
  });
};

// Newsletter
const initNewsletter = () => {
  document.querySelectorAll('.newsletter-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input[type="email"]');
      if (!validateFields([input])) return;
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        await callFunction('subscribeNewsletter', { email: input.value.trim(), website: form.elements.website?.value });
        showToast('Thank you. You are on our newsletter list.', 'success');
        form.reset();
      } catch (error) {
        showToast(functionErrorMessage(error), 'error');
      } finally {
        button.disabled = false;
      }
    });
  });
};

// Links that depend on site settings
const initContactLinks = () => {
  document.querySelectorAll('[data-whatsapp]').forEach((link) => {
    link.href = whatsappLink(link.dataset.whatsapp || 'Hello Wild Safari Tours, I would like to plan a safari.');
  });
  document.querySelectorAll('.social-link[data-social]').forEach((link) => {
    const url = SITE.social[link.dataset.social];
    if (url) link.href = url;
    link.classList.toggle('hidden', !url);
  });
};

// One failing feature must not take the rest of the page down with it.
const initMain = () => {
  [initNav, initDarkMode, initScrollAnimations, initCounters, initLazyLoading, initBackToTop,
    initContactLinks, initAuthUI, initSearchWidget, initNewsletter, applyCms].forEach((init) => {
    try {
      init();
    } catch (error) {
      console.error(`${init.name} failed`, error);
    }
  });
};

initMain();
