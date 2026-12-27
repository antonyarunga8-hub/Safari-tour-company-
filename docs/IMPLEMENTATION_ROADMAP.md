# Implementation roadmap

## Done on `feat/safari-platform-global-upgrade`

1. Audit of code, live site and Firebase setup
2. Backend: validation, pricing, rate limits, audit log, strict rules
3. Website: repaired scripts, honest results, account page, accessibility, smaller images
4. Staff portal: one secure React app covering bookings, quotes, packages, reviews, gallery, inquiries, activity, access
5. Automated tests, separate verification and deployment workflows, documentation

## Next, in order

1. **Owner decisions and console checks** in [PRODUCTION_READINESS_ASSESSMENT.md](PRODUCTION_READINESS_ASSESSMENT.md)
2. **First deployment and live smoke test**, following [DEPLOYMENT_AND_OPERATIONS_PLAN.md](DEPLOYMENT_AND_OPERATIONS_PLAN.md)
3. **Email**: SendGrid account and verified sender
4. **A separate staging project**: every alias in `.firebaserc` currently points at production
5. **App Check** on the website
6. **Dependency upgrades**: `firebase-functions`, `firebase-admin`, Firebase web SDK, and Node 24 before October 2027

## Later, if the business needs it

Departure dates with real availability · online deposits · more languages · using the resized image copies · address-based package pages for search engines
