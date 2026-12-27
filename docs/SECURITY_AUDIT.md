# Security audit and remediation record

Baseline: commit `7b6a852`. Evidence is from reading the code, running it locally, and read-only HTTP requests to the public site.
The **Remediation** column is filled in as fixes land on `feat/safari-platform-global-upgrade`.

| ID | Severity | Baseline finding | Evidence | Remediation |
|---|---|---|---|---|
| S1 | Critical | Stored XSS in the served admin page. Customer-controlled text (name, email, message, review) is interpolated into `innerHTML` unescaped, and anyone can create a booking or inquiry. A stranger could run script in an admin session. | `public/admin/index.html` (`bksHTML`, `inqHTML`, `revHTML`) | PENDING |
| S2 | High | `bookings` accepts any document from anyone: any `status` (including `confirmed`), any price, any `userId`, any size. | `firestore.rules`: `allow create: if true` | PENDING |
| S3 | High | `inquiries` accepts any document from anyone. | same | PENDING |
| S4 | High | Simulated authentication. Any failed sign-in or sign-up writes a fake user to `localStorage` and reports "Logged in successfully". | `public/assets/js/auth.js` catch blocks | PENDING |
| S5 | High | No rate limiting, duplicate detection or size limit on any public write path. | whole repo | PENDING |
| S6 | High | A signed-in user can create a review that is already `approved`. | `firestore.rules` reviews create | PENDING |
| S7 | Medium | A user can set `role: 'admin'` on their own `users` document, and the admin UI trusts that field. Data access still needs the custom claim, so this is UI exposure, not data exposure. | `firestore.rules`, `useAuth.jsx` | PENDING |
| S8 | Medium | The admin UI also trusts a hardcoded email list, and renders the portal for any signed-in user because `isAdmin` is never checked. | `App.jsx`, `useAuth.jsx`, `public/admin/index.html` | PENDING |
| S9 | Medium | HTML injection in outgoing email: customer name and dates go into HTML unescaped. | `functions/index.js` | PENDING |
| S10 | Medium | The server trusts a client-supplied `totalPrice`. | `onBookingCreate` | PENDING |
| S11 | Medium | Storage rules have no file type or size limits. | `storage.rules` | PENDING |
| S12 | Low | Toasts interpolate messages into `innerHTML`. | `main.js` `showToast` | PENDING |
| S13 | Low | No security response headers. | `firebase.json` | PENDING |
| S14 | Low | Local development talks to the production Firebase project (emulator lines commented out). | `firebase-config.js` | PENDING |
| S15 | Low | No audit trail of administrative actions. Admin role cannot be revoked. | `functions/index.js` | PENDING |

Not a finding: the Firebase web `apiKey` in client code is a public identifier, not a secret. No service-account keys, `.env` files or tokens are present in the repository or in its tracked history of config files.
