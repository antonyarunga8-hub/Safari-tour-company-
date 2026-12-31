# Production readiness assessment

> Written for an earlier phase and kept as history. The current document is [PRODUCTION-READINESS.md](PRODUCTION-READINESS.md).

**Verdict: the code is ready for a supervised first deployment. The live service is not ready until the blocking items are done.** Everything was tested on local emulators; nothing has been deployed.

## Blocking: only the owner can do these

| # | Item | Why |
|---|---|---|
| 1 | Check the Firebase project: Firestore exists, Blaze plan active, email and Google sign-in enabled | On 2026-12-27 the live database refused public reads and no functions were found |
| 2 | Save the live rules and any live data | Needed to roll back |
| 3 | Confirm the claims listed below | Untrue claims mislead customers |
| 4 | Have the terms and privacy pages reviewed by a lawyer | They were drafted from what the code does and the existing cancellation line, and now also cover partner applications, contact records, campaign links and WhatsApp; they are not legal advice |
| 5 | Approve and run the deployment, then the live checks | No authority was given to deploy |

## Claims to confirm

**Updated 30 December 2026:** the testimonials, company figures, "guaranteed" sightings and street address are now off the pages in this branch until you confirm them. See [CLAIMS-REGISTER.md](CLAIMS-REGISTER.md). The list below is the original finding.

- Testimonials: ten reviews share five names. They are no longer shown and are not counted in any average.
- "Founded in 2010", "award-winning", "5000+ happy travelers", "50+ expert guides", "15 awards"
- "Guaranteed" Big Five sightings in the Kenya Big Five safari
- Address "123 Safari Way", phone and WhatsApp +254 702398699
- "Free cancellation up to 30 days before"

Changed, and worth confirming:

- Hard-coded ratings ("4.9 / 250+ reviews") were removed because no reviews supported them.
- Safari end dates were one day too long. A 7-day safari from the 1st now ends on the 7th.
- Bookings say "request received, not confirmed" instead of "confirmed".
- Social links are hidden until real addresses are added under Settings in the portal.
- The marketing drafts, destination texts and reply templates were written for this project. Check each fact before publishing.

## Important, not blocking

| Item | Until then |
|---|---|
| SendGrid | Customers get a reference on screen but no email, and staff get no reminders by email. **Staff must check the portal for new requests.** |
| Meta WhatsApp account | Staff send from the WhatsApp app and record it by hand |
| Social media accounts | Icons stay hidden; the calendar can plan but nothing can be posted |
| App Check | Rate limits are the only defence against scripted submissions |
| Staging project | First live test happens in production |
| Backups, alerts, expiry policy | Set up on deployment day; see the operations plan |

## Assessment by area

| Area | State |
|---|---|
| Website, bookings, accounts, reviews | Implemented and tested on emulators |
| Staff portal, CRM, suppliers, content, marketing, tasks | Implemented and tested on emulators |
| Daily automation | Rules tested; the schedule has never fired |
| WhatsApp Cloud API | Written; never connected to Meta |
| Security rules and functions | Implemented and tested on emulators |
| Google sign-in, all email | Implemented, not verified |
| GitHub checks | Run on pull requests |
| GitHub deployment | The current manual workflow has never run. An older automatic one ran 16 times from August to 20 December 2026 and failed every time |
| Performance under load | Not measured |
