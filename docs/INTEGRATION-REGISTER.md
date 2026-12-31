# Integration register

"Tested" means tested by us in the emulators. No live account has been used, so nothing here is proven in production.

| Service | Purpose | State | Settings (names only) | Cost |
|---|---|---|---|---|
| Firebase Authentication | Customer and staff sign-in | Works in emulator. Live providers not checked | Web configuration in `public/assets/js/firebase-config.js` (not secret) | Free tier |
| Firestore | All records | Works in emulator | `firestore.rules`, `firestore.indexes.json` | Free tier, then per use |
| Storage | Photos and private papers | Works in emulator | `storage.rules` | Needs the Blaze plan on new projects |
| Cloud Functions and Scheduler | Business rules and hourly work | Work in emulator. The schedule itself has never fired | `functions/.env.example` | Needs the Blaze plan. One scheduled job |
| SendGrid | Customer, team and supplier email | Built with delivery reports, retries and a record of each email. Not connected | `SENDGRID_API_KEY`, `ADMIN_EMAIL`, `MAIL_FROM`, `SENDGRID_WEBHOOK_PUBLIC_KEY` | Owner's SendGrid plan |
| WhatsApp links | Staff write in the WhatsApp app and record it | Works, manual | Number in portal settings | Free |
| WhatsApp Business Platform | Receive and send from the portal | Built, not connected. Tested only with signed sample events and a stand-in for Meta | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Meta charges by message type |
| Visit counting | Daily totals of visitors who agree | Built, switched off. No outside company. See [VISITOR-COUNTING.md](VISITOR-COUNTING.md) | Portal switch | Database use only |
| Facebook Page | Posting approved items | Built, switched off, not connected. Tested only with a stand-in. Other networks are not built. See [SOCIAL-PUBLISHING.md](SOCIAL-PUBLISHING.md) | `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_TOKEN`, portal switch | See Meta's terms |
| Online payments | Card or mobile money | Groundwork only. No provider, no public address, no button. See [PAYMENTS-ARCHITECTURE.md](PAYMENTS-ARCHITECTURE.md) | None | Provider fees |
| App Check | Stops scripts calling public endpoints | Supported, off | `ENFORCE_APP_CHECK` | Free tier |
| Google Fonts | Typefaces | Works | None | Free |

## Accounts, tests and limits

| Service | Account and permission needed | How to test it | Known limits |
|---|---|---|---|
| Firebase Authentication | Owner of `safari-tour-701eb`. Email and Google providers on, website domain authorised | Sign up, verify the email, sign in both ways, open `/admin/` with a customer account and be refused | No two-factor sign-in |
| Firestore | Same project | Send a booking request and find it in the portal | One region, chosen once. Backups are not switched on |
| Storage | Same project, Blaze | Upload a photo in the portal and see smaller copies appear | Photos under 10 MB |
| Functions and Scheduler | Same project, Blaze. The deploying account needs functions, rules, indexes and hosting rights | Automation page shows a run dated today, one day after deployment | Hourly at best |
| SendGrid | Owner's account, a verified sender and a key limited to sending mail | [EMAIL-SETUP.md](EMAIL-SETUP.md), "Prove it works" | No bulk campaigns. Opens and clicks are not tracked, on purpose |
| WhatsApp links | A phone with WhatsApp on the business number | Press the WhatsApp button on the website | The system cannot see these messages. Staff record them |
| WhatsApp Business Platform | Meta business account, registered number, system user with messaging and management permission | [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md), "Prove it works" | Free text only within 24 hours, then approved templates |
| Visit counting | None | Switch on, visit twice, once with yes and once with no | Counts only visitors who agree |
| Facebook Page | Control of the Page and a Meta app | [SOCIAL-PUBLISHING.md](SOCIAL-PUBLISHING.md), "Prove it works" | No scheduled posting, no figures collected |
| Online payments | A provider you choose | Nothing to test yet | Not connected |
| App Check | Same project, a reCAPTCHA key | A booking works on the website and a scripted call is refused | Web provider still has to be added to the pages |
| Google Fonts | None | Pages show the brand typefaces | Visitors' browsers contact Google |

## Turning a service on

**SendGrid.** Follow [EMAIL-SETUP.md](EMAIL-SETUP.md).

**Google sign-in.** Follow [AUTH-SETUP.md](AUTH-SETUP.md).

**Health.** The Automation page lists missing settings and values that cannot be right, by name. **Check now** asks SendGrid and Meta whether they accept the credentials. It sends no message.

**WhatsApp Business Platform.** Follow [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md). Do not call it working until a real message has gone each way.

**App Check.** Register the site in the Firebase console, add the web provider key to the site, watch the metrics, then set `ENFORCE_APP_CHECK=true`.

Secrets belong in the untracked environment file or Secret Manager. Never paste them into source files, chat or screenshots.
