import { SITE } from './site-config.js';
import { escapeHtml, showToast } from './ui.js';

/** Shared addresses go through /share/, which gives other apps the right title and photo. */
export const showShare = (box, kind, slug, title) => {
  if (!box) return;
  const url = `${SITE.url}/share/${kind}/${encodeURIComponent(slug)}`;
  box.innerHTML = `
    <span>Share:</span>
    <a class="text-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${title}: ${url}`)}">WhatsApp</a>
    <a class="text-link" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">Facebook</a>
    <button type="button" class="text-link">Copy link<span class="sr-only"> to ${escapeHtml(title)}</span></button>`;
  box.classList.remove('hidden');
  box.querySelector('button').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied.', 'success');
    } catch {
      showToast(`Copy this address: ${url}`, 'info', 15000);
    }
  });
};
