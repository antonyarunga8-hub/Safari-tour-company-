/**
 * Counts visits, only when staff turned it on and the visitor agreed. Sends the page name, where the visit
 * came from and whether it is a phone. No number or cookie that could recognise somebody.
 */
import { callFunction } from './firebase-config.js';
import { getAttribution } from './attribution.js';

const KEY = 'visit-counting';
const YEAR_MS = 365 * 86400000;
const PRIVATE = ['trip', 'partner-documents', 'login', 'signup', 'account', 'privacy', 'terms', '404'];
// A browser that already says "do not track me" has answered. It is not asked again.
const refusedByBrowser = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
const page = window.location.pathname.replace(/^\/|\.html$/g, '').replace(/^index$/, '') || 'home';

const answer = () => {
  try {
    const { value, at } = JSON.parse(localStorage.getItem(KEY)) || {};
    return Date.now() - at < YEAR_MS ? value : null;
  } catch { return null; }
};
const remember = (value) => { try { localStorage.setItem(KEY, JSON.stringify({ value, at: Date.now() })); } catch { /* storage is blocked: asked again next time */ } };

let active = false;
const send = (data) => callFunction('countVisit', { consent: true, page, ...data }).catch(() => {}); // never in the visitor's way
const countPage = () => {
  let first = false;
  try {
    first = !sessionStorage.getItem('visit-counted');
    sessionStorage.setItem('visit-counted', '1');
  } catch { /* counted as a page view only */ }
  const { source = 'direct', campaign } = getAttribution() || {};
  const safari = page === 'package-detail' ? new URLSearchParams(window.location.search).get('slug') : null;
  send({ first, source: source.toLowerCase(), device: window.innerWidth < 768 ? 'phone' : 'computer', ...(campaign ? { campaign: campaign.toLowerCase() } : {}), ...(safari ? { safari } : {}) });
};
export const countStep = (step) => { if (active) send({ step }); };

const start = () => {
  if (active || PRIVATE.includes(page)) return;
  active = true;
  countPage();
};
const ask = () => {
  const box = document.createElement('section');
  box.className = 'consent-box';
  box.setAttribute('aria-label', 'Counting visits');
  box.innerHTML = `<p>May we count your visit? It helps us see which pages are useful. We keep totals only, nothing that identifies you. <a class="text-link" href="/privacy.html#visits">Read more</a></p>
    <div class="button-row"><button type="button" class="btn btn-outline" data-answer="no">No, thanks</button><button type="button" class="btn btn-outline" data-answer="yes">Yes, count me</button></div>`;
  box.addEventListener('click', (e) => {
    const value = e.target.dataset?.answer;
    if (!value) return;
    remember(value);
    box.remove();
    if (value === 'yes') start();
  });
  // Early in the page, so keyboard and screen reader users meet it first.
  document.getElementById('main')?.before(box);
};

/** The privacy page shows the current answer and lets people change it. */
const showChoice = () => {
  const place = document.getElementById('visit-choice');
  if (!place) return;
  const paint = () => {
    const value = refusedByBrowser ? 'no' : answer();
    place.innerHTML = refusedByBrowser ? '<p>Your browser asks not to be tracked, so your visits are not counted.</p>'
      : `<p>Your answer: <strong>${{ yes: 'visits are counted', no: 'visits are not counted' }[value] || 'not given, so visits are not counted'}</strong>.</p><button type="button" class="btn btn-outline">${value === 'yes' ? 'Stop counting my visits' : 'Allow counting'}</button>`;
    place.querySelector('button')?.addEventListener('click', () => { remember(value === 'yes' ? 'no' : 'yes'); if (value === 'yes') active = false; paint(); });
  };
  paint();
};

/** `settings`: the published site settings. */
export const initVisits = (settings) => {
  if (!settings?.visitorStats) return;
  document.getElementById('visits')?.classList.remove('hidden');
  showChoice();
  if (refusedByBrowser) return;
  const given = answer();
  if (given === 'yes') start();
  else if (!given && !PRIVATE.includes(page)) ask();
};
