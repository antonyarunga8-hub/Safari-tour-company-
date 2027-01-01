# Architecture

The diagram is in the [README](../README.md#architecture). Pages, functions, collections and roles are listed in the [system reference](SYSTEM-REFERENCE.md). The reasons for the main choices are in [decisions](ARCHITECTURE_DECISIONS.md).

## Parts

| Part | Source | Runs on |
|---|---|---|
| Website | `public/`, with the shared header and footer in `scripts/layout/` | Firebase Hosting |
| Staff portal | `admin/src/`, built into `public/admin/` | Firebase Hosting |
| Business rules | `functions/` | Cloud Functions, Node.js 22 |
| Records | `firestore.rules`, `firestore.indexes.json` | Cloud Firestore |
| Photos and documents | `storage.rules` | Cloud Storage |
| Accounts | Roles in the sign-in token | Firebase Authentication |
| Clock | `functions/operations.js` | Cloud Scheduler, hourly |

## How a booking request travels

```mermaid
sequenceDiagram
  actor T as Traveller
  participant W as Website
  participant F as Cloud Function
  participant D as Firestore
  actor S as Sales
  T->>W: Chooses a safari, dates and travellers
  W->>F: createBooking
  F->>F: Checks dates, limits, repeats, and works out the price itself
  F->>D: Saves the request with a reference
  F->>D: Event adds the customer, lead, task and notification
  F-->>T: Reference number, not confirmed yet
  S->>F: Sends a quote
  T->>F: Accepts it on the private trip page
  S->>F: Confirms the booking
```

Emails at these steps are sent only when SendGrid is connected.

## Rules of the design

- **Browsers read, functions write.** Security rules decide what a browser may read. Almost every change goes through a function that checks the role, validates and logs. The few exceptions are in the [system reference](SYSTEM-REFERENCE.md#architecture).
- **The server decides prices.** A price sent by a browser is never trusted.
- **Repeats are harmless.** Sending a form twice or running the automation twice creates nothing twice.
- **Outside services may fail.** A mail failure never loses a booking. What failed is recorded and shown to staff.
- **Nothing pretends.** A service that is not connected reports `not_configured`.

## Environments

On localhost the website and portal always use the emulators and the project `demo-wild-safari`. Staging is a checked copy for a separate project ([STAGING.md](STAGING.md)). Production is `safari-tour-701eb`.
