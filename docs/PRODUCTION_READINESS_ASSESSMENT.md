# Production readiness assessment

**Verdict: the code is ready for a supervised first deployment. The live service is not ready until the blocking items are done.** Everything was tested on local emulators; nothing has been deployed.

## Blocking: only the owner can do these

| # | Item | Why |
|---|---|---|
| 1 | Check the Firebase project: Firestore exists, Blaze plan active, email and Google sign-in enabled | On 2026-12-27 the live database refused public reads and no functions were found |
| 2 | Save the live rules and any live data | Needed to roll back |
| 3 | Confirm the claims listed below | Untrue claims mislead customers |
| 4 | Have the terms and privacy pages reviewed by a lawyer | They were drafted from what the code does and the existing cancellation line; they are not legal advice |
| 5 | Approve and run the deployment, then the live checks | No authority was given to deploy |

## Claims to confirm

All of these were on the site before this work. They were kept, because they are business content.

- Testimonials: ten reviews share five names. They show only until the first real review is approved and are not counted in any average.
- "Founded in 2010", "award-winning", "5000+ happy travelers", "50+ expert guides", "15 awards"
- "Guaranteed" Big Five sightings in the Kenya Big Five safari
- Address "123 Safari Way", phone and WhatsApp +254 702398699
- "Free cancellation up to 30 days before"

Changed, and worth confirming:

- Hard-coded ratings ("4.9 / 250+ reviews") were removed because no reviews supported them.
- Safari end dates were one day too long. A 7-day safari from the 1st now ends on the 7th.
- Bookings say "request received, not confirmed" instead of "confirmed".
- Social links are hidden until real addresses are added in `public/assets/js/site-config.js`.

## Important, not blocking

| Item | Until then |
|---|---|
| SendGrid | Customers get a reference on screen but no email. **Staff must check the portal for new requests.** |
| App Check | Rate limits are the only defence against scripted submissions |
| Staging project | First live test happens in production |
| Backups, alerts, expiry policy | Set up on deployment day; see the operations plan |

## Assessment by area

| Area | State |
|---|---|
| Website, bookings, accounts, reviews | Implemented and tested on emulators |
| Staff portal | Implemented and tested on emulators |
| Security rules and functions | Implemented and tested on emulators |
| Google sign-in, all email | Implemented, not verified |
| GitHub workflows | Written, never run |
| Performance under load | Not measured |
