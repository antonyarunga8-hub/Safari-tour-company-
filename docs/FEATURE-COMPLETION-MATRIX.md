# Feature completion matrix

**Complete** means: a real workflow, stored by the server, with permissions, validation, error messages, an automated test and a guide. It is proven on local emulators only. Nothing has been deployed.
**Partly** says what is missing. **Blocked** needs something only the owner can do. **Not built** is said plainly.

## Website

| Feature | State | Test |
|---|---|---|
| Packages, search, filters, itinerary, inclusions, extras, closed dates | Complete | `public.spec.js` |
| Destinations, gallery, reviews, pages, questions, team, offers from the portal | Complete. Real team photos, offers and biographies must come from you | `operations.spec.js`, `platform.test.js` |
| Booking and quote requests | Complete. Always shown as not confirmed | `public.spec.js` |
| Private trip page: quote, travellers, changes, cancellation, history | Complete | `operations.spec.js` |
| Customer account | Complete. Google sign-in not tested live | `public.spec.js` |
| Contact, newsletter, partner application, partner documents | Complete | `public.spec.js`, `operations.spec.js` |
| Search and sharing previews | Complete. Real social networks not tested | `platform.test.js` |
| Online payment | Groundwork only, no provider. See [PAYMENTS-ARCHITECTURE.md](PAYMENTS-ARCHITECTURE.md) | |

## Bookings and customers

| Feature | State |
|---|---|
| Quotes with expiry, acceptance and record of how it was accepted | Complete |
| Status history, owner, notes, trip information, reasons | Complete |
| Changes and cancellations asked for by the customer | Complete |
| Availability | Closed dates and a traveller limit per safari are enforced. Rooms and vehicles are not counted automatically |
| Leads, pipeline, sources, follow-ups, reasons lost | Complete |
| Repeat customers matched, duplicates shown, merging | Complete |
| Groups, tags, lifecycle | Complete |
| Exports with a reason, erasure on request | Complete |
| Review request after a trip | Task: complete. Email: blocked until SendGrid is connected |

## Content, suppliers and care

| Feature | State |
|---|---|
| Drafts, preview, approval, scheduling, versions, restore after deletion | Complete |
| Photo checks, smaller copies, rights and consent records | Complete |
| Supplier application, review, checks, documents, information requests, history | Complete |
| Supplier availability, trip assignment, expiry reminders | Complete |
| WhatsApp links with recorded messages, notes, escalation, approved templates | Complete |
| WhatsApp Business Platform | Blocked. Built and tested with signed sample events only |

## Marketing and operations

| Feature | State |
|---|---|
| Eight-week calendar, 64 items, 8 channels | Complete as drafts. Nobody has been assigned and nothing posted |
| Briefs, reviewer, deadlines, dependencies, approval, versions | Complete |
| Department functions and workload | Complete. Every function is empty until you assign people |
| Campaign and channel results | Complete for leads and bookings. Reach and engagement are entered by hand |
| Posting to social networks | Facebook: blocked until a Page is connected, tested with a stand-in. Others: not built. Posting by hand works |
| Email campaigns | Partly. Items can be planned and addresses exported. Bulk sending is not built |
| Tasks, notifications, reports, activity log | Complete |
| 16 automation rules with pause, retry and record | Complete in tests. The live clock has never fired |
| Seven roles plus administrator | Complete. Allowed and refused access tested |
| Email | Blocked until SendGrid is connected. Every send reports `not_configured` |
| Visit counting with permission | Complete in tests, switched off |
| Payment records, refunds, statement comparison | Complete in tests, switched off. Moves no money |
