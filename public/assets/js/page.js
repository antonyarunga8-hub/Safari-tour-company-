/** Shows a page written in the staff portal. */
import { showShare } from './share.js';
import { fetchPublished, heroImage, richText, setMeta } from './cms.js';

const byId = (id) => document.getElementById(id);
const init = async () => {
  let page;
  try {
    page = await fetchPublished('pages', new URLSearchParams(window.location.search).get('slug'));
  } catch {
    byId('page-status').textContent = 'This page could not be loaded. Please check your connection and try again.';
    return;
  }
  if (!page || page.builtIn) {
    byId('page-status').textContent = 'We could not find this page.';
    document.title = 'Page not found | Wild Safari Tours';
    document.body.classList.remove('has-hero'); // No photo behind the menu here, so it needs its plain style.
    return;
  }
  byId('page-status').remove();
  byId('page-content').classList.remove('hidden');
  heroImage(byId('hero-image'), page.heroImage || '/assets/images/sunset-acacia.jpg');
  byId('hero-title').textContent = page.heroTitle || page.title;
  byId('hero-text').textContent = page.heroText || '';
  byId('page-body').innerHTML = richText(page.body);
  setMeta({ title: page.seoTitle || page.title, description: page.seoDescription || page.heroText, image: page.socialImage || page.heroImage, socialTitle: page.socialTitle, socialDescription: page.socialDescription, path: `/page.html?slug=${encodeURIComponent(page.id)}` });
  if (page.status === 'published') showShare(byId('share'), 'page', page.id, page.title);
};
init();
