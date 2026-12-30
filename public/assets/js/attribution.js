/** Remembers, for this browser tab only, which campaign link or website brought the visitor here. */
const KEY = 'campaign';
const params = new URLSearchParams(window.location.search);
const tags = {};
['source', 'medium', 'campaign', 'content'].forEach((name) => {
  const value = params.get(`utm_${name}`);
  if (value && /^[A-Za-z0-9_.-]{1,80}$/.test(value)) tags[name] = value;
});

/** Without a campaign link: the kind of site, never its full address. */
const SITES = [
  [/(^|\.)google\./, 'google', 'search'], [/(^|\.)bing\.com$/, 'bing', 'search'], [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'search'], [/(^|\.)yahoo\./, 'yahoo', 'search'],
  [/(^|\.)instagram\.com$/, 'instagram', 'social'], [/(^|\.)(facebook\.com|fb\.me)$/, 'facebook', 'social'], [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin', 'social'], [/(^|\.)tiktok\.com$/, 'tiktok', 'social'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube', 'social'], [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x', 'social'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp', 'chat'],
];
export const fromReferrer = (referrer, own) => {
  let host;
  try { host = new URL(referrer).hostname; } catch { return null; }
  // Google sign-in returns through Firebase's own page. That is not where the visitor came from.
  if (host === own || host === 'accounts.google.com' || /\.firebaseapp\.com$/.test(host)) return null;
  const site = SITES.find(([pattern]) => pattern.test(host));
  return site ? { source: site[1], medium: site[2] } : { source: 'other_site', medium: 'referral' };
};

try {
  const found = Object.keys(tags).length ? tags : !sessionStorage.getItem(KEY) && fromReferrer(document.referrer, window.location.hostname);
  if (found) sessionStorage.setItem(KEY, JSON.stringify(found));
} catch { /* storage is blocked: requests still work, without the campaign */ }

export const getAttribution = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || undefined;
  } catch {
    return undefined;
  }
};
