# Testing and QA

## Results: final run, 2026-12-27, local emulators, Windows, Chrome

| Check | Command | Result |
|---|---|---|
| Lint (functions) | `npm run lint` | Pass |
| Shared header and footer in sync | `npm run layout -- --check` | Pass |
| Staff portal build | `npm run build` | Pass |
| Unit tests | `npm run test:unit` | 13 of 13 |
| Security rules and functions | `npm run test:emulator` | 26 of 26 |
| Browser tests | `npm run test:e2e` | 34 of 34 |

**Exit code 2 after a pass.** On this computer the last two commands ended with "An unexpected error has occurred" after every test had passed. The Firebase tool allows 5 seconds to upload its own usage statistics, and the connection was too slow. The line to trust is `Script exited successfully (code 0)`. If this ever fails a GitHub check, look for that line first.

## What the tests cover

- **Rules and functions:** authorized and unauthorized access to every collection; pricing; duplicate requests; rate limits; booking steps; admin access; audit log; review checks and ratings; image resizing.
- **Public site:** search, filters, booking, quotes, contact, newsletter, sign-up, sign-in, account, reviews, gallery keyboard use, unknown pages, database failure.
- **Staff portal:** refusal of customers, attempts to bypass the interface, script text from visitors, bookings, quotes, packages, reviews, inquiries, settings, access management, failed loads.
- **Quality:** automated WCAG 2 A/AA scan and sideways-scroll check of public pages at 1366, 375 (dark) and 320 px and of the portal at 1366 and 375 px; keyboard focus; security headers.

## Defects these tests found, now fixed

- The automatic review check could undo an administrator's approval.
- Keyboard focus did not enter the booking dialog when it opened.
- Gallery photos could not be opened until the database had answered.
- The framing header would also have covered `/__/auth/`, which Google sign-in may need to frame.

On phones, package names overlapped in the portal table. That was found by looking at screenshots, not by a test.

## Not tested

- Anything on the live Firebase project, including Google sign-in and all email
- The GitHub workflows, which have never run
- Safari, Firefox and real phones
- Screen readers, and text contrast over photos, which the scanner cannot judge
- Load, and page speed on slow connections. The Firebase libraries come from Google's servers; on the test connection one took 30 seconds. Browser tests use a local copy.

## Known dependency advisories

| Where | Advisories | Decision |
|---|---|---|
| Functions | 9 moderate | `sharp` updated to 0.35.6, which cleared the only high one. The rest are open. |
| Staff portal | 14 when last counted: 2 critical, 5 high, 7 moderate | In the build tool's development server and in Firebase code that runs only in Node, not in the browser. Clearing them needs major version upgrades; do that as separate work. Do not expose `npm run dev` to a network. |

## Running locally

- Java 17 or later and Node 22. This run used Node 26, so Node 22 is covered only once the GitHub check runs.
- The suites use this project's own ports (see `firebase.json`) and refuse to touch another project's emulators.
- With little free memory the Firestore emulator can stop mid-run. Set `JAVA_TOOL_OPTIONS=-Xmx400m` and `FUNCTIONS_DISCOVERY_TIMEOUT=60`, then try again.
