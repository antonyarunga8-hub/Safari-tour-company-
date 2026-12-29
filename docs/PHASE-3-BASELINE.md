# Phase 3 baseline

Recorded on 29 December 2026, before any phase 3 feature work.

## What was verified

| Item | Result |
|---|---|
| Remote | `https://github.com/antonyarunga8-hub/Safari-tour-company-.git` |
| `origin/main` | `e92991e`, "Merge pull request #2" |
| Pull request 1 | Merged as `327d328` |
| Pull request 2 | Merged as `e92991e`. The tree of `main` equals the reviewed branch head `918d766` |
| Working branch | `feat/phase-3-platform-completion`, created from `origin/main` |
| Snapshots | 76 JPEG files in `docs/snapshots` |

## Baseline checks

| Check | Result on the untouched branch |
|---|---|
| Functions lint | Clean |
| Unit tests | 25 of 25 passed |
| Shared header and footer | In sync |
| Portal production build | Succeeds, no change to the committed output |
| Emulator tests (rules, functions, operations) | First run 43 of 45: the functions emulator restarted because files were being edited while it ran. The function tests were repeated on a separate clean checkout of `main` and passed 15 of 15; the other 30 had passed in the first run |
| Browser tests | Not repeated. The same tree passed all 41 in continuous integration on `918d766` |

## Architecture

Firebase Hosting serves a plain JavaScript website from `public/` and a React portal built from `admin/` into `public/admin/`.
Cloud Functions (Node 22, `functions/`) make every change that involves money, access, customer data or business rules.
Firestore and Storage rules decide what a browser may read. Nothing here needs another framework.

## Gaps found by reading the code

| Area | Missing at baseline |
|---|---|
| Quotes | A customer could not read, accept or decline a quote. Staff confirmed it directly |
| Bookings | No status history, owner, traveller details, trip information, change or cancellation requests, closed dates or capacity |
| CRM | No duplicate detection or merging, no segments or lifecycle, no control or log of exports, no erasure |
| Content | Edits to a published item went live at once. No preview, approval, scheduled publishing or package versions. No editable questions, team profiles, offers or optional extras |
| Social previews | Tags were set by script, which social networks do not run |
| Suppliers | No driver, camp or tour operator types, information requests, document verification, contact history, unavailable dates or capacity check |
| WhatsApp care | No internal notes, escalation or approved templates |
| Marketing | No LinkedIn, theme, audience, call to action, reviewer, dependencies, department functions, workload or channel report |
| Automation | One on/off switch for everything, fixed hour, no retry, no daily summary |
| Portal | No notifications, reports, media library, manager role or operations role |
| Privacy | No erasure or retention workflow |

## Data relationships that new work must respect

- `bookings` had no link to `customers`. The link existed only through `leads.bookingId`.
- `customers`, `leads`, `tasks`, `interactions` and `conversations` use ids built from their reason, so repeats are harmless.
- `packages.isActive` is the publish switch, and old packages may lack it. Missing means published.
- Older bookings store contact details and dates in other shapes. `toBooking` in the portal reads them.

## Migration risk

No existing document has to change. New fields are optional and every reader must cope with their absence.
Existing bookings receive a `customerId` when an administrator runs "Bring in older requests", which was already repeatable.
