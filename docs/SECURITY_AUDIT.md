# Security audit and remediation record

Baseline: commit `7b6a852`. Evidence is from reading the code, running it locally, and read-only HTTP requests to the public site.
Fixes are on `feat/safari-platform-global-upgrade`, proven on emulators. **The live site keeps the baseline faults until this is deployed.**

| ID | Severity | Baseline finding | Evidence | Remediation |
|---|---|---|---|---|
| S1 | Critical | Stored XSS in the served admin page. Customer-controlled text (name, email, message, review) is interpolated into `innerHTML` unescaped, and anyone can create a booking or inquiry. A stranger could run script in an admin session. | `public/admin/index.html` (`bksHTML`, `inqHTML`, `revHTML`) | **Fixed.** Page replaced by the React portal. Browser test puts a script in a booking, inquiry and review. |
| S2 | High | `bookings` accepts any document from anyone: any `status` (including `confirmed`), any price, any `userId`, any size. | `firestore.rules`: `allow create: if true` | **Fixed.** Direct writes denied; `createBooking` sets status, price and user. Rules and functions tests. |
| S3 | High | `inquiries` accepts any document from anyone. | same | **Fixed.** Direct creates denied; `sendContactInquiry` validates. Rules and functions tests. |
| S4 | High | Simulated authentication. Any failed sign-in or sign-up writes a fake user to `localStorage` and reports "Logged in successfully". | `public/assets/js/auth.js` catch blocks | **Fixed.** Simulated sessions removed. Browser test with a wrong password. |
| S5 | High | No rate limiting, duplicate detection or size limit on any public write path. | whole repo | **Fixed.** 10 an hour per address, 5 per email, 24-hour duplicate check, length limits. Functions tests. App Check is still open. |
| S6 | High | A signed-in user can create a review that is already `approved`. | `firestore.rules` reviews create | **Fixed.** Rules force `pending` and one review per person per safari. Rules tests. |
| S7 | Medium | A user can set `role: 'admin'` on their own `users` document, and the admin UI trusts that field. Data access still needs the custom claim, so this is UI exposure, not data exposure. | `firestore.rules`, `useAuth.jsx` | **Fixed.** Rules refuse role changes and the portal ignores the field. Rules and browser tests. |
| S8 | Medium | The admin UI also trusts a hardcoded email list, and renders the portal for any signed-in user because `isAdmin` is never checked. | `App.jsx`, `useAuth.jsx`, `public/admin/index.html` | **Fixed.** Only the signed `admin` claim opens the portal. Browser tests. |
| S9 | Medium | HTML injection in outgoing email: customer name and dates go into HTML unescaped. | `functions/index.js` | **Fixed.** All values escaped; control characters removed from subjects. |
| S10 | Medium | The server trusts a client-supplied `totalPrice`. | `onBookingCreate` | **Fixed.** Price comes from the package document. Functions test. |
| S11 | Medium | Storage rules have no file type or size limits. | `storage.rules` | **Fixed.** Administrators only; JPEG, PNG or WebP under 10 MB. Rules tests. |
| S12 | Low | Toasts interpolate messages into `innerHTML`. | `main.js` `showToast` | **Fixed.** Messages are set as text. |
| S13 | Low | No security response headers. | `firebase.json` | **Fixed.** nosniff, Referrer-Policy, Permissions-Policy, framing blocked. The content policy does not restrict scripts yet. Browser test. |
| S14 | Low | Local development talks to the production Firebase project (emulator lines commented out). | `firebase-config.js` | **Fixed.** Localhost always uses emulators on ports unique to this project. |
| S15 | Low | No audit trail of administrative actions. Admin role cannot be revoked. | `functions/index.js` | **Fixed.** `auditLogs` is written by the server and closed to edits; access can be removed. Functions tests. |

Not a finding: the Firebase web `apiKey` in client code is a public identifier, not a secret. No service-account keys, `.env` files or tokens are present in the repository or in its tracked history of config files.

## Found and fixed during the upgrade

| ID | Finding | Fix |
|---|---|---|
| S16 | Staff notes were first stored on the booking, which its customer can read. Never deployed. | Moved to the administrator-only `bookingNotes`. Rules and functions tests. |
| S17 | Local scripts used the default emulator ports and could write into another project's emulator. | Own ports, and seeding checks which emulator it is talking to. |
| S18 | A supplier document could be replaced after upload in the emulator. Never deployed. | Rules now refuse to overwrite. Rules test. |

## Controls for the business records

- Every new collection refuses direct writes, for administrators too. `saveRecord` checks the role before and after the change, so a record cannot be moved into another team's area.
- Marketing staff see campaign totals, never customer details. Supplier staff cannot read customers.
- Customer names stay out of the activity log.
- The WhatsApp webhook accepts only calls signed with the Meta app secret, and answers 503 until it is configured.
- Partner applications are rate-limited, and the reply does not reveal whether an email already applied.
- Access tokens stay in function settings. The portal learns only whether they exist.

## Accepted or open


- App Check is not connected, so a determined attacker can still script submissions within the rate limits.
- The content security policy does not limit script sources; the import maps and external fonts and SDK need work first.
- Customers' names on approved reviews are public by design. The review document also exposes their internal account ID.
- No two-factor sign-in.
- Known vulnerabilities in dependencies: see [TESTING_AND_QA_STRATEGY.md](TESTING_AND_QA_STRATEGY.md).
