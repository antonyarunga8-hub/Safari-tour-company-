/**
 * Applies what staff published in the portal: contact details, page text, search details,
 * destinations and footer links. Every page is complete without it, so a failed read
 * leaves the original page in place.
 */
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase-config.js';
import { isPreview, previewRecords } from './preview.js';
import { SITE, whatsappLink } from './site-config.js';
import { initVisits } from './visits.js';
import { escapeHtml, safeImageUrl } from './ui.js';

const published = async (name) => await previewRecords(name) || (await getDocs(query(collection(db, name), where('status', '==', 'published')))).docs.map((d) => ({ ...d.data(), id: d.id }));
const lists = {};
/** Published records in the order staff chose. */
export const fetchPublishedList = (name) => {
  lists[name] ??= published(name).then((list) => list.sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name || a.title || '').localeCompare(String(b.name || b.title || ''))));
  return lists[name];
};
export const fetchDestinations = () => fetchPublishedList('destinations');
/** Published record, or null when it does not exist or is not public. */
export const fetchPublished = async (name, id) => {
  if (!/^[a-z0-9-]{1,100}$/.test(id || '')) return null;
  const draft = isPreview && (await previewRecords(name))?.find((r) => r.id === id);
  if (draft) return draft;
  try {
    const data = (await getDoc(doc(db, name, id))).data();
    return data?.status === 'published' ? { ...data, id } : null;
  } catch (error) {
    if (error.code === 'permission-denied') return null; // a draft
    throw error;
  }
};

const inline = (text) => escapeHtml(text)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\(((?:https:\/\/|\/(?!\/)|mailto:|tel:)[^\s)]+)\)/g, '<a class="text-link" href="$2">$1</a>');
/** Plain text with "## " headings and "- " lists. Everything is escaped first, so it can never add scripts. */
export const richText = (text) => String(text || '').split(/\n\s*\n/).map((block) => {
  const parts = [];
  let paragraph = [];
  let items = [];
  const flush = () => {
    if (paragraph.length) parts.push(`<p>${paragraph.join('<br>')}</p>`);
    if (items.length) parts.push(`<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`);
    paragraph = [];
    items = [];
  };
  block.split('\n').map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const heading = line.match(/^(##|###) (.+)/);
    if (heading) {
      flush();
      parts.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (line.startsWith('- ')) {
      if (paragraph.length) flush();
      items.push(inline(line.slice(2)));
    } else {
      if (items.length) flush();
      paragraph.push(inline(line));
    }
  });
  flush();
  return parts.join('');
}).join('');

export const setMeta = ({ title, description, image, path, socialTitle, socialDescription }) => {
  const set = (selector, value) => { if (value) document.querySelector(selector)?.setAttribute('content', value); };
  if (title) document.title = title.includes(SITE.name) ? title : `${title} | ${SITE.name}`;
  set('meta[property="og:title"]', socialTitle || title);
  set('meta[name="description"]', description);
  set('meta[property="og:description"]', socialDescription || description);
  if (image) set('meta[property="og:image"]', new URL(image, SITE.url).href);
  if (path) {
    set('meta[property="og:url"]', SITE.url + path);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE.url + path);
  }
};

/** Swaps the built-in phone, email and address wherever they appear. */
const applySite = (data) => {
  const digits = (value) => value.replace(/\D/g, '');
  const swap = (selector, matches, href, from, to) => document.querySelectorAll(selector).forEach((link) => {
    if (!matches(link)) return;
    link.href = href;
    link.childNodes.forEach((node) => { if (node.nodeType === Node.TEXT_NODE) node.textContent = node.textContent.replace(from, to); });
  });
  if (data.email) {
    const old = SITE.email;
    swap('a[href^="mailto:"]', (a) => a.getAttribute('href') === `mailto:${old}`, `mailto:${data.email}`, old, data.email);
    SITE.email = data.email;
  }
  if (data.phoneDisplay) {
    const old = SITE.phoneDisplay;
    swap('a[href^="tel:"]', (a) => digits(a.href) === digits(old), `tel:+${digits(data.phoneDisplay)}`, old, data.phoneDisplay);
    SITE.phoneDisplay = data.phoneDisplay;
  }
  if (data.whatsapp) {
    SITE.whatsapp = digits(data.whatsapp);
    document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
      link.href = whatsappLink(new URL(link.href).searchParams.get('text') || '');
    });
  }
  if (data.address) document.querySelectorAll('[data-site="address"]').forEach((el) => { el.innerHTML = escapeHtml(data.address).replace(/\n/g, '<br>'); });
  document.querySelectorAll('[data-social]').forEach((link) => {
    const url = data[link.dataset.social];
    if (!url || !/^https:\/\//.test(url)) return;
    link.href = url;
    link.classList.remove('hidden');
  });
  const bar = document.getElementById('announcement');
  if (bar && data.announcement) {
    bar.textContent = data.announcement;
    bar.classList.remove('hidden');
  }
};

const applyPage = async () => {
  const id = window.location.pathname.replace(/^\/|\.html$/g, '').replace(/^index$/, '') || 'home';
  if (!document.body.hasAttribute('data-cms')) return;
  const page = await fetchPublished('pages', id);
  if (!page) return;
  const heading = document.querySelector('main h1');
  const intro = heading?.nextElementSibling;
  if (page.heroTitle && heading) heading.textContent = page.heroTitle;
  if (page.heroText && intro?.tagName === 'P') intro.textContent = page.heroText;
  const body = document.querySelector('[data-cms-body]');
  if (page.body && body) body.innerHTML = richText(page.body);
  setMeta({ title: page.seoTitle, description: page.seoDescription, socialTitle: page.socialTitle, socialDescription: page.socialDescription, image: page.socialImage });
};

const applyFooter = async () => {
  const [destinations, pages] = await Promise.all([fetchDestinations(), published('pages')]);
  const places = document.getElementById('footer-destinations');
  if (places && destinations.length) {
    places.innerHTML = destinations.slice(0, 6).map((d) => `<li><a href="/destination.html?slug=${escapeHtml(d.id)}">${escapeHtml(d.name)}, ${escapeHtml(d.country)}</a></li>`).join('');
  }
  const extra = pages.filter((p) => !p.builtIn && p.showInFooter).slice(0, 8);
  document.getElementById('footer-pages')?.insertAdjacentHTML('beforeend', extra.map((p) => `<li><a href="/page.html?slug=${escapeHtml(p.id)}">${escapeHtml(p.title)}</a></li>`).join(''));
};

export const applyCms = () => Promise.all([
  getDoc(doc(db, 'settings', 'site')).then((snap) => { if (snap.exists()) { applySite(snap.data()); initVisits(snap.data()); } }),
  applyPage(),
  applyFooter(),
].map((work) => work.catch((error) => console.warn('Showing the original content:', error.message))));

export const heroImage = (el, url) => {
  const safe = safeImageUrl(url);
  if (safe) el.src = safe;
  else el.remove();
};
