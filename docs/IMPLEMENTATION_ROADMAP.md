# Implementation roadmap

## Done: first upgrade, merged to `main`

1. Audit of code, live site and Firebase setup
2. Backend: validation, pricing, rate limits, audit log, strict rules
3. Website: repaired scripts, honest results, account page, accessibility, smaller images
4. Staff portal: one secure React app covering bookings, quotes, packages, reviews, gallery, inquiries, activity, access
5. Automated tests, separate verification and deployment workflows, documentation

## Done on this branch: business operating system

Full result per area: [BUSINESS_OPERATIONS_AUDIT.md](BUSINESS_OPERATIONS_AUDIT.md).

1. Roles, validated records, audit log and rules for every new collection
2. CRM, WhatsApp care, suppliers and services per trip
3. Destinations, page editing, versions, search text, generated sitemap, partner application page
4. Eight-week marketing calendar with approval, campaigns and report
5. Tasks, team page, daily reminders, connection status

## Next, in order

1. **Owner decisions and console checks** in [PRODUCTION_READINESS_ASSESSMENT.md](PRODUCTION_READINESS_ASSESSMENT.md)
2. **First deployment and live smoke test**, following [DEPLOYMENT_AND_OPERATIONS_PLAN.md](DEPLOYMENT_AND_OPERATIONS_PLAN.md)
3. **Email**: SendGrid account and verified sender. Reminders, partner confirmations and review requests depend on it.
4. **WhatsApp**: Meta business account, then a live test
5. **A separate staging project**: the tools are ready, the project is not created yet. See [STAGING.md](STAGING.md)
6. **App Check** on the website
7. **Dependency upgrades**: `firebase-functions`, `firebase-admin`, Firebase web SDK, and Node 24 before October 2027

## Later, if the business needs it

WhatsApp template messages outside the 24-hour window · posting to social networks · supplier sign-in and rate cards · merging duplicate customers · departure dates with real availability · online deposits · more languages · using the resized image copies · address-based package pages for search engines
