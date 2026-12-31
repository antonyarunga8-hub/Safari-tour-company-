# Posting to social networks

**Your team posts by hand, and that keeps working.** The portal can also post approved items to a Facebook Page. That part is built and switched off. It has been tested only against a stand-in: **no real post has ever been made.**

| Channel | State |
|---|---|
| Facebook Page | Built, not connected |
| Instagram | Not built. Needs a professional account linked to a Page, and a public photo address for every post |
| LinkedIn, TikTok, YouTube, X | Not built. Each needs its own developer account, and some need a review or a paid plan |
| Website, email, WhatsApp items | Not posted from here |

## How posting works

1. Only an **approved** item can be posted, by a marketing lead or manager, with one press. Nothing is posted on a timer.
2. The link gets campaign tags. With a photo, the link goes into the text.
3. Accepted by Facebook: the item becomes published, with the address of the post.
4. Refused: the reason is shown and the item stays approved.
5. **No clear answer:** the post may be online. The portal does not try again by itself. It creates a task to look on the Page first. Facebook offers no way to recognise a repeated post, so a person has to decide.

Likes, reach and comments are not collected. Staff copy those figures, as before.

## Connecting your Page

You do this yourself. Never paste the token into chat, a source file or a screenshot.

1. You need full control of the Facebook Page and a Meta developer app that belongs to your business.
2. Create a **Page** access token for a person who may create content on the Page, with `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`.
3. Ask Meta, or check in the app's dashboard, whether App Review is needed for posting to your own Page. We could not confirm this.
4. Put `FACEBOOK_PAGE_ID` and `FACEBOOK_PAGE_TOKEN` in the untracked environment file or Secret Manager. See `functions/.env.example`.
5. After an approved deployment, open Automation. The Facebook row names anything missing.
6. Under Settings, switch on "Posting to social networks".

## Prove it works

Post one real, approved item. Open the address shown and check the text, photo and link. Then switch posting off and confirm that the button is gone. Until this is done, do not call it working.

Tokens expire or are withdrawn. The portal then says that the token must be replaced, and your team posts by hand meanwhile.
