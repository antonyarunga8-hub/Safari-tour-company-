# Final acceptance review: pull request 3

30 December 2026. Branch `feat/phase-3-platform-completion`, compared with `main`. Nothing was deployed or merged, and production was never contacted.

## Recommendation

**Approve merging, as long as the GitHub check on the latest commit is green. Do not approve deployment yet.**

Merging changes no live system: deployment is a separate workflow that a person starts by hand. The review found no way around sign-in or roles, and no lost feature. It did find real faults, listed below. They were fixed on this branch and each one that could be tested has a test. Deployment depends on the blockers in section 6.

## How it was reviewed

- Three separate reviews of the code: security and privacy; workflows and automation; website, portal and regressions against `main`. Every finding acted on was checked in the code first.
- Scripted checks of all 64 calendar items, all 189 pictures and all dependencies.
- Tests on local emulators. Results are at the end.

## 1. Verified and working

"Verified" means it ran on local emulators. Nothing here has been proven on the live service.

| Area | Evidence |
|---|---|
| Access | Every collection and stored file tried as each role, allowed and refused. Supplier papers: suppliers team, managers and administrators only |
| Website | Search, booking, quotes, contact, accounts, reviews, questions, sharing previews, error states |
| Booking journey | Quote, acceptance, confirmation, travellers, change and cancellation requests, amendments, trip information |
| CRM | Leads, customers, duplicates, merging, exports with a reason, erasure |
| CMS | Draft, preview, review, approval, scheduling, versions, restore after deletion |
| Suppliers | Application, information request, private upload, document check, steps, availability |
| Care | Messages recorded by staff, notes, assignment, escalation, template approval |
| Marketing calendar | 64 drafts, 8 weeks by 8 channels, no missing fields or duplicates. Assignment, review, approval, publishing record and results work. **Nobody is assigned and nothing is posted** |
| Automation | All 16 rules, see below |
| Pictures | 189 valid JPEG files in 8 folders and 3 sizes, none blank or duplicated, all linked in the index. Three screens exist in desktop size only. The pictures of Suppliers, Campaigns, Automation, Customers and Media library were taken just before this review and miss small changes, such as the new export button. Retaking them did not finish on the owner's computer; run `npm run snapshots` when it is less busy |
| Pull requests 1 and 2 | No function was lost. Intended changes are listed under "Changes staff will notice" |

### The 16 rules

Each rule has a test that it picks the right record, gives it to the right person, does not repeat itself and can be paused.

- **Daily tasks (12):** lead follow-up, quiet lead, quote follow-up, quote expired, trips, waiting conversation, escalation, conversation follow-up, supplier documents, supplier information, data retention, content.
- **Email (3):** review requests, task digest, daily summary. Tested with the email service replaced on this computer. No real email was sent.
- **Hourly (1):** scheduled website content.

Permissions: only an administrator can run the rules by hand or change their settings. A rule that fails does not stop the others, is tried again alone up to three times that day, and is shown on the Automation page. The function that production will call was run directly, but **the live clock has never fired**.

## 2. Implemented, waiting for outside accounts

| Feature | Needs | Until then |
|---|---|---|
| Email | SendGrid account, sender address | Nothing is sent, and the portal says so |
| WhatsApp Business Platform | Meta business account, number, approved app | Staff write in the WhatsApp app and record it. This is **manual work, not an integration** |
| Google sign-in | Switched on in the Firebase console | Never tested. Email sign-in is tested |

## 3. Not implemented

- Online payment. Only a design exists.
- Posting to social networks. Staff post by hand and enter the address and the results.
- Bulk email or newsletters. Addresses are collected and can be exported.
- Visitor analytics. Reports count leads and bookings, plus figures staff type in.
- WhatsApp message templates approved by Meta.
- Automatic counting of rooms, vehicles and guides per trip.
- Two-factor sign-in, and deletion of a website account by its owner.

## 4. Faults found, and remaining risks

### Fixed in this review

| Fault | Effect |
|---|---|
| Erasure missed profiles merged twice, the original message after an email correction, some tasks and notices | Personal data stayed after "The person was erased" |
| Deleting a customer kept merged copies | The same |
| Phone numbers were written to the activity log | Could not be erased |
| Two customers with one phone shared a conversation | Messages filed under the wrong person |
| A reply could go to a customer's other number | Would matter once WhatsApp is connected |
| A sent quote's price could be changed before the customer answered | Confirmed at a price they had not accepted |
| Private trip links could not be ended, and showed health details after the trip | Privacy |
| Supplier contacts were exported without a reason or a log entry | Contradicted the documents |
| Suppliers could be booked past the end of their licence or insurance | Safety and liability |
| Cancelled trips left suppliers confirmed; moved trips and second quotes got no reminder | Missed work |
| Refused emails counted as success | Hidden failures |
| An interrupted merge could not be finished | Orphaned records |
| Marketing staff could not see earlier versions | Hidden feature |
| "Nothing was changed" shown when slow work was still running | Misleading |
| A traveller row without a name was dropped, with a success message | A lost allergy note |
| Figures nobody entered were shown as zero | Invented result |
| A week 8 draft claimed eight weeks of answered questions | Invented claim |
| One high security warning in the deployed functions (`node-forge`) | Updated within the supported range |

### Remaining

| Risk | Level | Note |
|---|---|---|
| Hidden safaris and photos can be read by a technical visitor | Low | The website hides them, but the database allows it. The same rule applied to safaris before this work. Do not put secrets in a hidden safari |
| Library warnings | Low to medium | Functions: 9 moderate. Portal: 1 critical and 5 high in Firebase parts that are not in the published files. Developer tools: 37, never deployed. The rest need major upgrades |
| Sales can export leads, with customer names | Low | Contact details are not in that list. A reason is needed and the export is logged |
| Private links do not end by themselves | Medium | Staff can replace a customer's link |
| Two people editing one record | Low | If a colleague saves first, unsaved typing is lost |
| A manager may approve website text that changed after they opened it | Low | Reload before approving |
| Two calendar items can wait for each other | Low | Neither can be published until one link is removed |
| Refusing a supplier paper after accepting it keeps its expiry date | Low | Correct the date by hand |
| Phone numbers without a country code are read as Kenyan | Low | A foreign number may match the wrong customer |
| Portal pages load whole collections | Later | Fine for thousands of records |

## 5. Decisions for the owner

Business rules changed by this pull request:

1. **A quote needs a price and a recorded acceptance before it is confirmed.** Enforced by the server. After confirmation, sales can still change the total with a reason, without a new acceptance.
2. **Reply templates need a manager's approval.** Enforced for the template list. Staff can still type their own message.
3. **Only managers export customers and bookings.** Enforced. On your instruction sales can no longer export bookings either. Every export is logged with its reason.
4. **Package and photo changes go through the server.** Enforced. A second person's approval is **off** until you switch it on under Automation.
5. **A team profile needs recorded consent.** Enforced. It is a tick by staff, so keep the written agreement yourself.

Added while fixing faults:

6. A supplier whose licence or insurance ends before the service ends cannot be used for it.
7. The price of a sent quote changes only through a new quote, or when staff record how the customer agreed.
8. Marketing writers cannot approve their own text. Administrators still can.

Also yours to decide: which held-back claims are true ([CLAIMS-REGISTER.md](CLAIMS-REGISTER.md)); how long data is kept (nothing is deleted automatically; the retention rule is empty and only ever creates a task); legal review of the privacy policy, terms and [data protection notes](DATA-PROTECTION.md).

### Changes staff will notice

- Existing reply templates cannot be used until a manager approves them.
- The lead export has new columns, and no longer has "Owner" and "Reason lost".
- Sales can no longer export the customer list or the bookings.

## 6. What blocks deployment

1. Your approval. Unverified public claims are already off the website and stay off until you confirm them.
2. Blaze plan and a budget alert confirmed for `safari-tour-701eb`.
3. Firestore, Storage and the sign-in providers checked in the console.
4. Existing data exported and the current rules saved. Backups are **not switched on**.
5. Privacy policy and terms reviewed by an adviser.
6. No separate staging project exists, so the first deployment is also the first live test. Create one, or agree a quiet time and follow [DEPLOYMENT_AND_OPERATIONS_PLAN.md](DEPLOYMENT_AND_OPERATIONS_PLAN.md) step by step.

7. The Firebase web key restricted to your website address in the Google Cloud console. GitHub shows one open secret alert for it. It is a public identifier that every visitor's browser receives, not a password, and no private key was found in the history. Without a restriction, others can use it to spend your quota.

App Check is off. Switch it on after the first deployment works.

## Test results

Commit `b0872e2`, all code included, on a clean computer: [GitHub check](https://github.com/antonyarunga8-hub/Safari-tour-company-/actions/runs/52778253928), 30 December 2026. **Passed.** Later commits on this branch change documents only.

| Check | Result |
|---|---|
| Lint, shared header and footer, portal build | Pass |
| Unit tests | 30 of 30 |
| Security rules and functions | 94 of 94 (29 new) |
| Browser tests | 45 of 45, several extended |

On the owner's computer the complete server suite and the workflow browser tests did not finish cleanly in one run. Other projects used nearly all its memory, and Windows reported "The paging file is too small". Two GitHub runs during the review failed one test each, both because of the test. One expected the wrong name for an exported file. The other sometimes counted a task left by the test before it. Both tests were corrected and the application was not at fault.

**Not tested:** the live project, Google sign-in, real email or WhatsApp delivery, the hourly clock, the deployment workflow, Safari, Firefox, real phones, screen readers, and heavy load.
