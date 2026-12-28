# Architecture decisions

**ADR-001: Keep the stack.** Vanilla HTML, CSS and JavaScript for the website, React and Vite for the staff portal, Firebase behind both. No fault found in the audit was caused by the stack.

**ADR-002: The React portal is the only admin.** The hand-written `public/admin/index.html` built HTML from customer text (stored XSS) and duplicated the React app that was already in `admin/`. React escapes text by default. `npm run build` writes `public/admin`, and the output stays in Git so a plain hosting deploy works.

**ADR-003: Visitors never write bookings, inquiries or sign-ups directly.** Callable functions validate, price, rate-limit, de-duplicate and record them. Rules deny direct writes, for administrators too. Cost: the website depends on deployed functions, which need the Blaze plan.

**ADR-004: Deletion goes through one audited function.** Rules deny all deletes. Other admin edits are direct writes that rules accept only when `updatedBy` is the caller and `updatedAt` is the server time; triggers copy them to `auditLogs`.

**ADR-005: Administrator means the `admin` claim in the signed token.** The email list and `users.role` no longer count. `users.role` is still written for display.

**ADR-006: Merging does not deploy.** The old workflow published to production on every push to `main`. Verification now runs on pull requests and `main`; deployment is started by hand and sends rules, functions and website together, because each needs the others.

**ADR-007: Quotes are bookings with `type: 'quote'` and no price.** One queue and one status flow for staff. The old `quotes` collection could never be written, so nothing needs migrating.

**ADR-008: Localhost always uses emulators and a demo project.** The ports are unique to this repository (auth 9299, Firestore 8280, functions 5201, storage 9399, hosting 5200). Default ports let one project's scripts write into another project's emulator, which happened during this work. Seeding now stops unless this project's emulators are running.

**ADR-009: The built-in catalogue is a fallback and the seed.** Pages read Firestore first. Booking always needs the package to exist in Firestore, because the server sets the price.

**ADR-010: Node.js 22 for functions.** Node 20 was decommissioned on 2026-10-30. Node 22 is deprecated on 2027-04-30 and stops deploying on 2027-10-31.

**ADR-011: Staff notes live in `bookingNotes`.** Customers can read their own `bookings` document, so nothing private may be stored there.

**ADR-012: Shared navigation and footer are copied in by a script.** `scripts/layout/*.html` is the source, `npm run layout` updates every page, and CI checks they match. This avoids a site generator.
