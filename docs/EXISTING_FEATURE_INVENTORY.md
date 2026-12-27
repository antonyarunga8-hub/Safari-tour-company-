# Existing feature inventory (baseline `7b6a852`)

Status key: **V** implemented and verified · **U** implemented, unverified · **P** partial · **S** UI-only or simulated · **M** missing · **B** blocked externally.

| Feature | Baseline status | What was actually found |
|---|---|---|
| Any public-page JavaScript | **Broken** | `auth.js` has a syntax error (duplicated template fragment, line 127) since commit `7401313`. `main.js` imports it, and every page loads `main.js`. Reproduced in Chrome on all pages; the live site's copy also fails to parse. |
| Home page | P | Everything below the hero is invisible: `.animate-on-scroll` waits for JavaScript that never runs. |
| Package catalogue | S | Hardcoded array in `packages.js`. Never reads Firestore, so admin edits have no public effect. |
| Package detail | S | Same array. An unknown slug silently shows the Serengeti package. |
| Booking request | S | Cannot run (above). Even when parsed, `booking.js` calls `initBookingForm` before it is defined. A failed write shows "Request submitted!". |
| Custom quote | S | Writes to `quotes`, which has no security rule, so it is always denied, then reports success. |
| Contact form | S | A failed write shows "Inquiry received!". |
| Newsletter | S | Submit handler only calls `preventDefault()`. |
| Email/password sign-in | S | Failures are reported as success. |
| Google sign-in | S | Failure signs the visitor in as "Google Traveler". |
| Customer booking history | M | Promised in login page copy; no page exists. |
| Reviews: display | S | Hardcoded list. Header "4.9 / 250+ reviews" is static text. |
| Reviews: submit | P | Writes `package`/`date` where the backend and admin expect `packageId`/`createdAt`, so ordered admin queries omit it. |
| Gallery | P | Static images; ignores the `gallery` collection. The lightbox has no closed state and sits on the page. |
| Admin: served page | U | Hand-written single file, vulnerable to XSS (S1). |
| Admin: React app | U | Builds, but its bundle is not referenced by the served `index.html`. |
| Admin: delete booking, update/delete inquiry | S | Buttons exist; rules deny every call. |
| Booking emails | B/P | Needs `SENDGRID_API_KEY`. Also reads `customer.*` and `travelDates`, which the public form never sends, so it always exits early. |
| Review profanity filter | **Broken** | `bad-words` v4 exports `{ Filter }`; `new Filter()` throws `not a constructor`. |
| Image resizing | U | Code present; no upload UI exists to trigger it. |
| Algolia search sync | S | Logs a TODO. |
| Payments | M | None. No payment UI claims otherwise. |
| Privacy policy, terms | M | Links go to `#`, yet sign-up requires agreeing to them. |
