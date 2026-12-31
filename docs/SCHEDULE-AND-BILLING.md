# Scheduled work and what it costs

One scheduled function, `dailyAutomation`, runs every hour in Nairobi time. **It has never run on the live project.** The emulator does not fire schedules, so the tests call it directly.

| When | Work |
|---|---|
| Every hour | Publish approved website drafts that are due. Try waiting emails and WhatsApp messages again. Clear old email texts and unmatched WhatsApp reports |
| Once a day, at the hour on the Automation page | Follow-ups for leads and quotes; departures and returns; waiting and escalated conversations; supplier papers that expire; marketing items without approval; review requests; each person's due tasks; the daily summary |

Why hourly: scheduled publishing and message retries need it. The daily rules run once, and a failed rule is tried twice more that day. Every rule creates its task once, however often it runs. An administrator can pause a rule or all of them; publishing and retries continue, because a person already approved that content or message.

New booking, inquiry and supplier emails do not wait for the schedule. They go out when the record is created.

## Billing

**Nothing here activates billing.** Functions and the schedule need the Blaze plan, which only the owner can switch on.

- One scheduled job and about 720 runs a month, plus one call for each request, message and webhook report.
- Google gives a monthly free amount for functions, database use and a few scheduled jobs. A small company may stay inside it, but Blaze has **no hard spending limit**. Look up the current amounts at firebase.google.com/pricing.
- Set a budget alert before deploying. An alert only sends an email; it does not stop the spending.
- Functions are limited to 10 instances each, which caps the cost of a flood of calls.

## Check after deployment

The next day the Automation page must show a run with that date. If it does not, look in Google Cloud under Cloud Scheduler, and in the function's logs.
