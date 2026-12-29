/** Remembers, for this browser tab only, which campaign link brought the visitor here. */
const KEY = 'campaign';
const params = new URLSearchParams(window.location.search);
const tags = {};
['source', 'medium', 'campaign', 'content'].forEach((name) => {
  const value = params.get(`utm_${name}`);
  if (value && /^[A-Za-z0-9_.-]{1,80}$/.test(value)) tags[name] = value;
});

try {
  if (Object.keys(tags).length) sessionStorage.setItem(KEY, JSON.stringify(tags));
} catch { /* storage is blocked: requests still work, without the campaign */ }

export const getAttribution = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || undefined;
  } catch {
    return undefined;
  }
};
