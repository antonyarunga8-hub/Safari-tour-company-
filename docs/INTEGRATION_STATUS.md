# Integration status

"Emulator" means proven against local Firebase emulators only. **Nothing here has been tested against the live project.**

| Integration | Status | What is needed |
|---|---|---|
| Firebase Hosting | Live site runs the old code. New version: emulator. | Deployment |
| Firestore, rules, indexes | Emulator | Enable the API or check its state (reads were refused on 2026-12-27), deploy, seed |
| Authentication: email and password | Emulator | Confirm the provider is enabled in the console |
| Authentication: Google | Code present, **not tested** | Enable the provider; test on the deployed site |
| Verification and password reset email | Requested by code, delivery **not tested** | Check the templates and sender in the console |
| Cloud Functions | Emulator. None found deployed. | Blaze plan (owner's decision), deployment |
| Storage uploads and resizing | Emulator. Pages use the original upload; the resized copies are created but not yet used. | Storage bucket, deployment |
| SendGrid | **Blocked.** Without a key, each booking records `not_configured`. Sending has never been tested. | Account, key, verified sender |
| WhatsApp | Link that opens a chat. No API. | Confirm +254 702398699 is the right number |
| App Check | Server switch only; the website does not send tokens | Register the site, add the client code, then set `ENFORCE_APP_CHECK=true` |
| Analytics | A `measurementId` exists; nothing is collected | Decision and consent notice |
| Payments | None. No page claims otherwise. | Provider, contract, separate project |
| Algolia search | Not used. `syncSearchIndex` only logs. | Nothing: browser filtering suits this catalogue size |
| KES price | A rate typed in by staff, labelled as approximate | Staff keep it current |
| Newsletter | Addresses are stored and can be exported. Nothing is sent. | Mailing service, unsubscribe process |
