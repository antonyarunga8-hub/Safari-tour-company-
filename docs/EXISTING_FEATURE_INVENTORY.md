# Existing feature inventory (baseline `7b6a852`, compared with this branch)

> Written for an earlier phase and kept as history. The current document is [PLATFORM-INVENTORY.md](PLATFORM-INVENTORY.md).

Status key: **V** implemented and verified · **U** implemented, unverified · **P** partial · **S** UI-only or simulated · **M** missing · **B** blocked externally.

In the "Now" column, **V** means verified on local emulators, not on the live project. Test evidence: [TESTING_AND_QA_STRATEGY.md](TESTING_AND_QA_STRATEGY.md).

| Feature | Baseline status | What was actually found | Now |
|---|---|---|---|
| Any public-page JavaScript | **Broken** | `auth.js` has a syntax error (duplicated template fragment, line 127) since commit `7401313`. `main.js` imports it, and every page loads `main.js`. Reproduced in Chrome on all pages; the live site's copy also fails to parse. | **V** |
| Home page | P | Everything below the hero is invisible: `.animate-on-scroll` waits for JavaScript that never runs. | **V** |
| Package catalogue | S | Hardcoded array in `packages.js`. Never reads Firestore, so admin edits have no public effect. | **V** from Firestore; built-in list only if the database is unreachable or empty |
| Package detail | S | Same array. An unknown slug silently shows the Serengeti package. | **V** |
| Booking request | S | Cannot run (above). Even when parsed, `booking.js` calls `initBookingForm` before it is defined. A failed write shows "Request submitted!". | **V** server-priced, stored as pending |
| Custom quote | S | Writes to `quotes`, which has no security rule, so it is always denied, then reports success. | **V** staff set the price |
| Contact form | S | A failed write shows "Inquiry received!". | **V** |
| Newsletter | S | Submit handler only calls `preventDefault()`. | **V** stored only; nothing is sent |
| Email/password sign-in | S | Failures are reported as success. | **V** |
| Google sign-in | S | Failure signs the visitor in as "Google Traveler". | **U** failures now reported; never tested against Google |
| Customer booking history | M | Promised in login page copy; no page exists. | **V** account page |
| Reviews: display | S | Hardcoded list. Header "4.9 / 250+ reviews" is static text. | **V** approved reviews only; older testimonials are held back until confirmed |
| Reviews: submit | P | Writes `package`/`date` where the backend and admin expect `packageId`/`createdAt`, so ordered admin queries omit it. | **V** |
| Gallery | P | Static images; ignores the `gallery` collection. The lightbox has no closed state and sits on the page. | **V** |
| Admin: served page | U | Hand-written single file, vulnerable to XSS (S1). | Replaced by the React app |
| Admin: React app | U | Builds, but its bundle is not referenced by the served `index.html`. | **V** |
| Admin: delete booking, update/delete inquiry | S | Buttons exist; rules deny every call. | **V** through audited functions |
| Booking emails | B/P | Needs `SENDGRID_API_KEY`. Also reads `customer.*` and `travelDates`, which the public form never sends, so it always exits early. | **B** needs SendGrid; skipping is recorded on the booking |
| Review profanity filter | **Broken** | `bad-words` v4 exports `{ Filter }`; `new Filter()` throws `not a constructor`. | **V** |
| Image resizing | U | Code present; no upload UI exists to trigger it. | **V** pages do not use the smaller copies yet |
| Algolia search sync | S | Logs a TODO. | **M** not needed at this size |
| Payments | M | None. No payment UI claims otherwise. | **M** |
| Customers, leads, follow-ups, contact history | M | None. | **V** |
| Destinations, page text, versions, search text | M | Fixed in HTML files. | **V** |
| Supplier applications, onboarding, documents, trip services | M | None. | **V** |
| WhatsApp conversations and templates, by hand | M | A chat link only. | **V** |
| WhatsApp sending and receiving through Meta | M | None. | **B** written and tested against a stand-in for Meta; needs Meta credentials |
| Marketing calendar, approvals, campaign report | M | None. | **V** |
| Posting to social networks | M | None. | **M** staff post by hand |
| Team roles, responsibilities, tasks | M | One administrator role. | **V** |
| Daily reminders | M | None. | **V** run by hand on emulators; the 06:00 schedule needs deployment |
| Task, supplier and review-request emails | M | None. | **B** needs SendGrid |
| Privacy policy, terms | M | Links go to `#`, yet sign-up requires agreeing to them. | **U** pages exist; legal review needed |
