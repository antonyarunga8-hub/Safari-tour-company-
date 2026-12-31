# Production readiness

Everything open, in one list: [PROJECT-REGISTER.md](PROJECT-REGISTER.md).

**The code is ready for review. The live service is not ready until the steps below are done.** The live site still runs the old version with the faults in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## Before deployment (owner)

| # | Action | Why |
|---|---|---|
| 1 | Review and merge pull requests 3, 4 and 5, in that order | Your approval is required |
| 2 | Check that `safari-tour-701eb` is on the Blaze plan and set a budget alert | Functions and the hourly job need it. It can cost money |
| 3 | Check Firestore, Storage and the sign-in providers in the console | Never verified from here |
| 4 | Export existing data and save the current rules | Needed to go back |
| 5 | Confirm or correct the business facts below | They are public claims |
| 6 | Have the privacy policy and terms reviewed | See [DATA-PROTECTION.md](DATA-PROTECTION.md) |

## Facts on the website that only you can confirm

Claims about size, age, awards, guaranteed sightings, the street address and the supplied testimonials are **off the website** until you confirm them. Their exact wording is kept in [CLAIMS-REGISTER.md](CLAIMS-REGISTER.md).

Still shown, and yours to check: the phone, WhatsApp number and email address, and the four people on the About page, whose pictures are stock photos of animals and vehicles.

## After deployment

Follow the checks in [DEPLOYMENT_AND_OPERATIONS_PLAN.md](DEPLOYMENT_AND_OPERATIONS_PLAN.md). Then, in the portal:

1. Give each person a role and, for marketing, a function.
2. Automation: choose default owners and the manager, press **Bring in older requests**, and look the next day whether the daily run happened.
3. Add the starter templates, questions, destinations and the eight-week plan. Check, approve and publish them.
4. Send one real booking request and follow it to the end.

## Optional services

SendGrid and WhatsApp: see [INTEGRATION-REGISTER.md](INTEGRATION-REGISTER.md) and [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md). Without email, staff send the private links themselves and customers get no automatic messages.

## Known limits

- One database region, one hosting site, no staging project yet. Create one and do the trial run in [STAGING.md](STAGING.md) before real customers depend on the system.
- Portal pages load whole collections. This is fine for thousands of records, not for hundreds of thousands.
- No bulk email, online payment or two-factor sign-in. Posting works for Facebook only, once connected.
- Visit counting, payment records and posting are off until an administrator switches them on.
- Rooms, vehicles and guides are not counted automatically. Staff check them.
- App Check is off, and the content policy does not restrict scripts.
- Closed dates and capacity stop new requests and confirmations. They do not move bookings that already exist.

## Backup and going back

Backups are **not switched on**. After moving to Blaze, turn on scheduled Firestore backups and object versioning for Storage, and test one restore. The commands for returning to an earlier version are in the deployment plan. Content edits can be undone in the portal.
