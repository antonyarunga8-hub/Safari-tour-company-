# Technical gap analysis

What was missing at the baseline, and what remains. Fixed faults are in the [security](SECURITY_AUDIT.md), [UX](FRONTEND_UX_AUDIT.md) and [admin](ADMIN_PORTAL_AUDIT.md) records.

| Area | Baseline | Now | Remaining gap |
|---|---|---|---|
| Public scripts | None ran, on any page | Working | None known |
| Bookings and quotes | Reported success without saving | Saved, priced by the server | **No availability or inventory.** Staff check by hand, and pages say so. |
| Accounts | Failures reported as success | Real sign-in, trip history | Google sign-in untested; customers cannot cancel online or delete their account |
| Reviews | Hardcoded | Moderated, rating calculated | Site testimonials need confirming |
| Staff portal | Open to any signed-in user, XSS | Five staff roles and administrators, enforced by the server | No two-factor sign-in |
| Email | Never sent | Ready, off | Needs SendGrid; no automatic retry |
| Business operations | None | CRM, care, suppliers, content, marketing, tasks | See [BUSINESS_OPERATIONS_AUDIT.md](BUSINESS_OPERATIONS_AUDIT.md) |
| Abuse control | None | Rate limits, honeypot, duplicate check | App Check not connected |
| Portal scale | Reads whole collections | Same, one live subscription each, paged on screen | Reads grow with history. Query by date beyond a few thousand bookings. |
| Images | 0.7 to 1.2 MB each | 18 to 223 KB for built-in photos | Uploaded photos are served at full size |
| Search engines | Little metadata | Titles, sitemap, robots, 404 | Safari pages are filled in by script and share one file |
| Environments | One project for everything | Local emulators | No staging project |
| Tests | None | Unit, rules, functions, browser, accessibility | No load test and no live test; Chrome only |
