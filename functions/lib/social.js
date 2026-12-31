/**
 * Posting approved content to social networks. Each network is one adapter. An adapter works only when its
 * credentials are set AND an administrator switched posting on. The manual way of working never depends on it.
 */
const logger = require('firebase-functions/logger');

const setting = (name) => (process.env[name] || '').trim();
/** Limits that pass by themselves. Nothing was posted. */
const TEMPORARY = [4, 17, 341, 368, 80001];
const REASONS = {
  10: 'The connection may not post to this Page. Give it the pages_manage_posts permission.', 190: 'The Facebook access token has expired or was withdrawn. An administrator has to replace it.',
  324: 'Facebook could not use this photo.', 506: 'Facebook says the same post is already on the Page. Look there first.',
};
const reasonFor = (code) => REASONS[code] || (code >= 200 && code < 300 ? REASONS[10] : TEMPORARY.includes(code) ? 'Facebook is busy or limits us at the moment. Try again later.' : `Facebook gave error ${code}.`);
const graph = () => `https://graph.facebook.com/${setting('FACEBOOK_API_VERSION') || 'v27.0'}`;

const facebook = {
  ready: () => Boolean(setting('FACEBOOK_PAGE_ID') && setting('FACEBOOK_PAGE_TOKEN')),
  /** With a photo the link goes into the text, because a photo post has no link of its own. */
  publish: async ({ text, link, imageUrl }, request = fetch) => {
    const [edge, body] = imageUrl ? ['photos', { url: imageUrl, caption: [text, link].filter(Boolean).join('\n\n') }] : ['feed', { message: text, link }];
    try {
      const response = await request(`${graph()}/${setting('FACEBOOK_PAGE_ID')}/${edge}`, {
        method: 'POST', headers: { authorization: `Bearer ${setting('FACEBOOK_PAGE_TOKEN')}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
      });
      const answer = await response.json().catch(() => ({}));
      const id = answer.post_id || answer.id;
      if (response.ok && id) return { ok: true, postId: String(id), url: `https://www.facebook.com/${encodeURIComponent(id)}` };
      const code = answer.error && answer.error.code;
      logger.error('Facebook did not accept a post', { status: response.status, code });
      // Codes 1 and 2 are faults at Facebook, and no code at all is no answer: the post may be online.
      return code > 2 ? { ok: false, outcome: 'refused', reason: reasonFor(code) } : { ok: false, outcome: 'unknown' };
    } catch (error) {
      logger.error('Facebook could not be reached', { name: error.name });
      return { ok: false, outcome: 'unknown' };
    }
  },
};

/** Instagram, LinkedIn, TikTok, YouTube and X need their own accounts and reviews first: docs/SOCIAL-PUBLISHING.md. */
const ADAPTERS = Object.freeze({ facebook });
const adapterFor = (channel) => (Object.prototype.hasOwnProperty.call(ADAPTERS, channel) ? ADAPTERS[channel] : null);

module.exports = { adapterFor };
