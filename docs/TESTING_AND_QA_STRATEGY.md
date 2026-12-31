# Testing and QA

## Results: 2026-12-30, GitHub check on commit b0872e2, Ubuntu, Node 22, Chromium

| Check | Command | Result |
|---|---|---|
| Lint (functions) | `npm run lint` | Pass |
| Shared header and footer in sync | `npm run layout -- --check` | Pass |
| Staff portal build | `npm run build` | Pass |
| Unit tests | `npm run test:unit` | 30 of 30 |
| Security rules and functions | `npm run test:emulator` | 94 of 94 |
| Browser tests | `npm run test:e2e` | 45 of 45 in one run |

**On the owner's computer.** The computer ran out of memory when the whole browser suite ran at once beside other projects, so it was run in parts and each part repeated until it had a clean result. On 2026-12-30 it was too busy to finish every suite ("The paging file is too small"), so the GitHub check, which runs everything together, is the result to trust.

**Exit code 2 after a pass.** On this computer the last two commands ended with "An unexpected error has occurred" after every test had passed. The Firebase tool allows 5 seconds to upload its own usage statistics, and the connection was too slow. The line to trust is `Script exited successfully (code 0)`. If this ever fails a GitHub check, look for that line first.

## What the tests cover

- **Rules and functions:** authorized and unauthorized access to every collection; pricing; duplicate requests; rate limits; booking steps; admin access; audit log; review checks and ratings; image resizing.
- **Public site:** search, filters, booking, quotes, contact, newsletter, sign-up, sign-in, account, reviews, gallery keyboard use, unknown pages, database failure.
- **Staff portal:** refusal of customers, attempts to bypass the interface, script text from visitors, bookings, quotes, packages, reviews, inquiries, settings, access management, failed loads.
- **Business workflows, start to finish:** website message to won lead; WhatsApp record, assignment and resolution; partner application to a confirmed service on a trip; destination and page publishing seen on the public site; content review by a second person, publishing and results; staff access, tasks and automation. Unauthorized roles are refused for each area.
- **Customer journey:** quote, private page, acceptance, confirmation, travellers, a change request, staff agreement and trip information; extras, closed dates and full safaris.
- **Phase 3 controls:** drafts, preview, approval, scheduling, restore after deletion; private supplier page and document checks; merging, exports and erasure; pausing and retrying automation; every role allowed and refused.
- **Outside services:** WhatsApp and email are tested against stand-ins, including refusals and a wrong webhook signature. No real message was sent.
- **Quality:** automated WCAG 2 A/AA scan and sideways-scroll check of public pages at 1366, 375 (dark) and 320 px and of the portal at 1366 and 375 px; keyboard focus; security headers.

## Defects these tests found, now fixed

- The automatic review check could undo an administrator's approval.
- Keyboard focus did not enter the booking dialog when it opened.
- Gallery photos could not be opened until the database had answered.
- The framing header would also have covered `/__/auth/`, which Google sign-in may need to frame.

- Administrators could not load tasks: the rule judged each record, so the database refused the unfiltered list. Found by looking at the snapshots; a test now lists every collection as an administrator, and screen checks fail on any load error.

On phones, package names overlapped in the portal table. That was found by looking at screenshots, not by a test.

- Phase 3: a confirmed trip that began as a quote kept its old total when a traveller was added, and staff had no field to correct it.
- Found by looking at the pictures: portal dialogs left a bright strip at the top, and the menu was unreadable on "not found" pages.

## Not tested

- Anything on the live Firebase project, including Google sign-in and all email
- The current GitHub deployment workflow, which is started by hand and has never run. An older automatic version ran 16 times from August to 20 December 2026 and failed every time
- WhatsApp and email delivery, and the hourly schedule
- Safari, Firefox and real phones
- Screen readers, and text contrast over photos, which the scanner cannot judge
- Load, and page speed on slow connections. The Firebase libraries come from Google's servers; on the test connection one took 30 seconds. Browser tests use a local copy.

## Known dependency advisories

| Where | Advisories | Decision |
|---|---|---|
| Functions | 9 moderate | The high one, `node-forge`, was fixed on 2026-12-30 by updating it to 1.6.0. The others need a major upgrade of `firebase-admin`. |
| Staff portal | 12: 1 critical, 5 high, 6 moderate | `websocket-driver`, `undici` and `@grpc/grpc-js` run only in Node and are not in the built portal. Clearing them needs Firebase 13. |
| Developer tools | 37: 1 critical, 11 high, 25 moderate | Mostly inside `firebase-tools`. They run on your computer and in the GitHub check, never on the website. |

Plan these major upgrades as separate work with the whole test suite. Do not expose `npm run dev` to a network.

## Running locally

- Java 17 or later and Node 22. The GitHub check uses Node 22; the owner's computer has Node 26.
- The suites use this project's own ports (see `firebase.json`) and refuse to touch another project's emulators.
- With little free memory the Firestore emulator can stop mid-run. Set `JAVA_TOOL_OPTIONS=-Xmx400m` and `FUNCTIONS_DISCOVERY_TIMEOUT=60`, then try again.
