# Firebase integration audit

| Service | Baseline state |
|---|---|
| Hosting | Live at `https://safari-tour-701eb.web.app` (HTTP 200 on 2026-12-27). Serves the broken `auth.js`. |
| Authentication | Email/password and Google used in code. Which providers are enabled in the console: **not verifiable from here**. |
| Firestore | An unauthenticated REST read of `packages` returned `PERMISSION_DENIED: Permission denied on the service`, although the repository's rules allow public reads. The deployed state therefore differs from the repository, or the API is not enabled. **Needs checking in the console.** |
| Functions | `sendContactInquiry` and `setAdminRole` return 404 in `us-central1`. No sign that functions are deployed. |
| Storage | Rules exist; no code uploads anything. |
| Rules | Do not cover `quotes`; no `delete` for bookings; no `update`/`delete` for inquiries; no `create` for `users`, so sign-up profile writes are denied. |
| Indexes | Missing `bookings(userId, createdAt)` for customer history. |
| Emulators | Configured, but the client never connects to them. |

The admin dashboard's "Firebase Blaze Active / Healthy" card is static text, not a check.
