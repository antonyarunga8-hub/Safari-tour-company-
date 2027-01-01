# Project register

1 January 2027, for Phases 3, 4 and 5, staging and the brand. **Production was never contacted, and nothing is deployed.** With the owner's approval, pull requests 3 (`bc04e4a`), 4 (`1843c42`), 5 (`d9d44e7`) and 6 (`b285683`) were merged into `main` on 31 December 2026.

"Verified" means it passed automated tests against local emulators or on GitHub's computers. Outside services were replaced by stand-ins. Nothing here is proven on the live service.

## Pull requests, in merge order

| Order | Pull request | Branch | Content |
|---|---|---|---|
| 1 | [3](https://github.com/antonyarunga8-hub/Safari-tour-company-/pull/3) | `feat/phase-3-platform-completion` | Platform completion and acceptance fixes |
| 2 | [4](https://github.com/antonyarunga8-hub/Safari-tour-company-/pull/4) | `feat/phase-4-integrations` | Email, WhatsApp, sign-in, schedule, health checks |
| 3 | [5](https://github.com/antonyarunga8-hub/Safari-tour-company-/pull/5) | `feat/phase-5-insight` | Visits, payment records, posting, reports |
| 4 | [6](https://github.com/antonyarunga8-hub/Safari-tour-company-/pull/6) | `feat/staging-environment` | Tools and guide for a staging project |
| 5 | Open for review | `feat/wild-safari-brand-readme-assets` | Logo, README, documents, screenshots |

The first four are merged. Merge the last one only when the GitHub check on the latest commit is green. Merging does not deploy.

## Completed and verified in tests

| Area | Notes |
|---|---|
| Website, bookings, quotes, CRM, CMS, suppliers, marketing calendar, staff tasks | [FEATURE-COMPLETION-MATRIX.md](FEATURE-COMPLETION-MATRIX.md) |
| Booking and customer exports | Managers only, with a reason, logged |
| Email records, retries, delivery reports, blocked addresses | A refused email never counts as sent |
| WhatsApp receiving, sending, status and retries | Manual WhatsApp still works without it |
| Google sign-in setting, account linking rules, sign-out everywhere | Email sign-in tested. Google itself never tested |
| Hourly schedule | The function is called by tests. **The clock has never fired** |
| Health check of settings and connections | No live credentials have been checked |
| Visitor counting with permission | Off |
| Payment records, refunds, statement comparison | Off |
| Facebook posting | Off, not connected |

## Not built

Online payment (groundwork only), Instagram and other networks, bulk email, two-factor sign-in, automatic counting of rooms and vehicles, self-service deletion of a website account.

## Pending credentials and outside accounts

You enter these yourself, in the untracked environment file or Secret Manager. Never in chat or source files.

| Service | Account | Settings | Guide |
|---|---|---|---|
| SendGrid | Account, verified sender | `SENDGRID_API_KEY`, `ADMIN_EMAIL`, `MAIL_FROM`, `SENDGRID_WEBHOOK_PUBLIC_KEY` | [EMAIL-SETUP.md](EMAIL-SETUP.md) |
| WhatsApp | Meta business account, number | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md) |
| Facebook Page | Page control, Meta app | `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_TOKEN` | [SOCIAL-PUBLISHING.md](SOCIAL-PUBLISHING.md) |
| Google sign-in | Firebase project owner | Provider switched on, website domain allowed | [AUTH-SETUP.md](AUTH-SETUP.md) |
| Payment provider | Not chosen | None yet | [PAYMENTS-ARCHITECTURE.md](PAYMENTS-ARCHITECTURE.md) |

## What can cost money

| Service | Why |
|---|---|
| Firebase Blaze plan, for the live project and again for staging | Functions, the schedule and Storage need it. It has no hard spending limit. See [SCHEDULE-AND-BILLING.md](SCHEDULE-AND-BILLING.md) |
| SendGrid, WhatsApp, payment provider | Their own prices. Check them before you decide |
| Backups | Stored data is charged |

## Security risks still open

| Risk | Level | What to do |
|---|---|---|
| Live site still runs the old version and its faults | High | [SECURITY_AUDIT.md](SECURITY_AUDIT.md). Ends with an approved deployment |
| Firebase web key without a website restriction | Medium | Restrict it in the Google Cloud console. It is public by design |
| Library warnings | Low to medium | 9 in functions, 12 in the portal's tools, 37 in developer tools. The rest need major upgrades, planned separately |
| Private customer links do not end by themselves | Medium | Replace a link when needed |
| App Check off | Medium | Switch on after the first deployment works |
| No two-factor sign-in | Medium | Give staff strong, separate passwords |
| Visit totals can be inflated within an hourly limit | Low | Treat them as a guide |
| Hidden safaris and photos can be read by a technical visitor | Low | Put nothing secret in them |

## Your decisions

1. Which held-back claims are true: [CLAIMS-REGISTER.md](CLAIMS-REGISTER.md).
2. How long customer data is kept. Nothing is deleted automatically.
3. Legal review of the privacy policy, terms and [DATA-PROTECTION.md](DATA-PROTECTION.md).
4. Whether to count visits, keep payment records and post to Facebook from the portal.
5. Payment provider, deposit rules and refund rules.
6. Who holds each role and marketing function.

## Approvals needed from you

Merging each pull request. Blaze plan and budget alert. Outside accounts. Changes to live sign-in settings. Deployment. Switching on visits, payment records or posting.

## What blocks deployment

1. The approvals above.
2. The live Firestore, Storage and sign-in settings checked by you.
3. Live data exported, current rules saved, backups switched on and one restore tried.
4. The trial run on a staging project, which the owner chose on 31 December 2026. The tools are ready; the owner creates the project: [STAGING.md](STAGING.md).
5. Smoke tests and someone to watch the logs: [DEPLOYMENT_AND_OPERATIONS_PLAN.md](DEPLOYMENT_AND_OPERATIONS_PLAN.md).

## Recovery point

Taken on 30 December 2026, before Phase 4:

- Git tag `checkpoint/phase-3-accepted-2026-12-30` at commit `ad9b116`, on the owner's computer only.
- A full copy of the Git history: `C:\Users\anton\Development\Checkpoints\safari-tour-company-2026-12-30.bundle`. To open it: `git clone <file> <new folder>`.

It holds code only. **It is not a backup of the live database.**

## Tests that failed on the way

| What failed | Cause | Result |
|---|---|---|
| An email report named after a built-in word was accepted as a state | Application | Fixed |
| An accepted email without details was treated as failed, so a second copy could go out | Application | Fixed |
| Two schedulers could both send a waiting email when clocks differed | Application | Fixed |
| Button names differed from their visible text on three pages | Application, accessibility | Fixed |
| A test signed in again before the sign-out had finished | Test | Fixed |
| Two dialogs open at once in a payment test | Test | Fixed |
| Seven faults found by an independent review of Phases 4 and 5: old booking news sent after newer news, emails left behind after erasing a person, a changed WhatsApp template keeping its approval, changed words shown as sent, and three smaller ones | Application | Fixed in pull request 4, with tests for the main ones |
| Server and browser runs on the owner's computer that timed out | Too little memory, and ports used by another project | Run on GitHub instead |

## Pictures

[The screenshots](../assets/screenshots/README.md) were all retaken on 1 January 2027 with the new logo. They use demo records in a test database. The question shown to website visitors has no picture, because visit counting is off.
