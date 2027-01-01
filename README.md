<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.png">
    <img src="assets/brand/logo-light.png" alt="Wild Safari Tours" width="380">
  </picture>
</p>

<p align="center"><strong>A safari website and the staff system behind it: bookings, customers, suppliers, content and marketing in one place.</strong></p>

<p align="center">
  <a href="https://github.com/antonyarunga8-hub/Safari-tour-company-/actions/workflows/verify.yml"><img src="https://github.com/antonyarunga8-hub/Safari-tour-company-/actions/workflows/verify.yml/badge.svg?branch=main" alt="Automated checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2D5016" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js-22%2B-2D5016" alt="Node.js 22 or newer">
  <img src="https://img.shields.io/badge/Firebase-Auth%20%C2%B7%20Firestore%20%C2%B7%20Functions%20%C2%B7%20Storage-D49028" alt="Firebase">
</p>

Wild Safari Tours is a tour business in Nairobi, Kenya, offering safaris in Kenya, Tanzania and Rwanda. Travellers use the website to explore safaris, ask for a quote or a booking, and follow their trip. Staff use a private portal to answer them, prepare quotes, work with suppliers, edit the website and plan marketing.

> **Status, January 2027.** The system described here is built and passes its automated tests on local emulators. **This version is not deployed.** The public address still runs an older version. Email, WhatsApp, Google sign-in and Facebook are built but not connected. Online payment is not available. See [Current status](#current-status).

**Contents:** [Preview](#preview) · [What it does](#what-it-does) · [Architecture](#architecture) · [Technology](#technology) · [Run it locally](#run-it-locally) · [Security and privacy](#security-and-privacy) · [Deployment](#deployment) · [Current status](#current-status) · [Roadmap](#roadmap) · [Documents](#documents)

## Preview

These are real screenshots of this version running on a test computer. People, bookings and suppliers named "Demo" are test records. All pictures, with sizes and dates, are in the [screenshot index](assets/screenshots/README.md).

<p align="center"><img src="assets/screenshots/public/homepage-top-desktop.jpg" alt="Homepage of the website" width="100%"></p>

### Website and customer journey

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/public/package-detail-top-desktop.jpg" alt="Safari page with price and highlights"><br><sub><b>Safari page.</b> Itinerary, price, what is included, optional extras.</sub></td>
    <td width="50%"><img src="assets/screenshots/booking/request-2-travellers-desktop.jpg" alt="Booking request, travellers step"><br><sub><b>Booking request.</b> Four short steps, no payment.</sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/booking/request-4-received-desktop.jpg" alt="Booking request received"><br><sub><b>Received.</b> A reference number, and clear words that nothing is confirmed yet.</sub></td>
    <td><img src="assets/screenshots/booking/customer-quote-top-desktop.jpg" alt="Customer reading a quote"><br><sub><b>Quote.</b> Read and accepted on a private page.</sub></td>
  </tr>
</table>

### Staff portal

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/administration/dashboard-desktop.jpg" alt="Staff dashboard"><br><sub><b>Dashboard</b></sub></td>
    <td width="50%"><img src="assets/screenshots/booking/staff-quote-accepted-desktop.jpg" alt="Accepted quote in the portal"><br><sub><b>Bookings and quotes</b></sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/crm/customer-detail-desktop.jpg" alt="Customer profile"><br><sub><b>Customers and leads (CRM)</b></sub></td>
    <td><img src="assets/screenshots/cms/page-editor-desktop.jpg" alt="Page editor"><br><sub><b>Website content (CMS)</b></sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/suppliers/supplier-onboarding-desktop.jpg" alt="Supplier onboarding"><br><sub><b>Supplier onboarding</b></sub></td>
    <td><img src="assets/screenshots/marketing/calendar-desktop.jpg" alt="Eight-week marketing calendar"><br><sub><b>Eight-week marketing calendar</b></sub></td>
  </tr>
</table>

### On a phone

The website and the portal adapt to phones and tablets. There is no separate app.

<table>
  <tr>
    <td width="25%"><img src="assets/screenshots/public/navigation-menu-mobile.jpg" alt="Website menu on a phone"></td>
    <td width="25%"><img src="assets/screenshots/booking/request-3-summary-mobile.jpg" alt="Booking summary on a phone"></td>
    <td width="25%"><img src="assets/screenshots/administration/dashboard-mobile.jpg" alt="Staff dashboard on a phone"></td>
    <td width="25%"><img src="assets/screenshots/administration/tasks-mobile.jpg" alt="Tasks on a phone"></td>
  </tr>
</table>

## What it does

| Area | What works, proven by automated tests |
|---|---|
| **Website** | Safaris with search, filters, itineraries, prices and extras. Destinations, gallery, questions, reviews approved by staff, contact, newsletter. Light and dark colours |
| **Bookings and quotes** | Requests, quotes with an end date, acceptance, traveller details, change and cancellation requests, a private trip page |
| **Customer accounts** | Sign up, verified email, trip history, sign out on every device |
| **Customers (CRM)** | Profiles, leads and pipeline, owners, contact history, follow-ups, merging duplicates, export with a reason, erasure on request |
| **Content (CMS)** | Packages, destinations, pages, gallery, questions, offers and team profiles, with drafts, preview, approval, scheduling and earlier versions |
| **Suppliers** | Public application, review, private document page, document checks, expiry reminders, work on trips |
| **Marketing** | Eight-week calendar with 64 draft items, campaigns, creative briefs, approval, workload, results from leads and bookings |
| **WhatsApp care** | Staff write in the WhatsApp app and record the conversation: owner, notes, escalation, approved reply templates |
| **Team** | Seven roles plus administrator, tasks, notifications, reports, activity log |
| **Automation** | 16 rules, such as follow-ups, quote reminders and supplier document expiry. Each can be paused, and each run is recorded |

What is only partly built or waiting for an outside account is listed under [Current status](#current-status). The full list is the [feature completion matrix](docs/FEATURE-COMPLETION-MATRIX.md).

## Architecture

```mermaid
flowchart LR
  visitor([Travellers]) --> site[Public website<br/>HTML, CSS, JavaScript]
  partner([Suppliers]) --> site
  staff([Staff]) --> portal[Staff portal<br/>React]

  subgraph portalareas [Inside the portal]
    crm[Customers and bookings]
    cms[Website content]
    sup[Suppliers]
    mkt[Marketing]
  end
  portal --- portalareas

  subgraph firebase [Firebase]
    auth[Authentication<br/>accounts and roles]
    fn[Cloud Functions<br/>business rules]
    db[(Firestore<br/>records)]
    files[(Storage<br/>photos and documents)]
    clock[Hourly schedule]
  end

  site --> auth
  portal --> auth
  site -->|requests| fn
  portal -->|changes| fn
  site -.->|reads what the rules allow| db
  portal -.->|reads what the rules allow| db
  portal --> files
  fn --> db
  fn --> files
  clock --> fn

  fn -.->|not connected| mail[SendGrid email]
  fn -.->|not connected| wa[WhatsApp Business]
  fn -.->|not connected| fb[Facebook Page]
```

Browsers read the database directly, within the security rules. Almost every change goes through a Cloud Function, which checks the person's role, validates the data and writes the activity log. More in [Architecture](docs/ARCHITECTURE.md).

## Technology

| Part | Built with |
|---|---|
| Website | HTML5, CSS3 and JavaScript modules, without a framework |
| Staff portal | React 18, Vite 5, Tailwind CSS 3 |
| Sign-in | Firebase Authentication, with roles in the sign-in token |
| Data and files | Cloud Firestore, Cloud Storage for Firebase |
| Business rules | Cloud Functions for Firebase, 2nd generation, Node.js 22 |
| Tests | Node test runner, Firebase rules testing, Playwright, axe accessibility checks |
| Hosting and checks | Firebase Hosting, GitHub Actions |

## Run it locally

You need [Node.js](https://nodejs.org/) 22 or newer, Java 17 or newer for the Firebase emulators, and Google Chrome for the browser tests.

```bash
git clone https://github.com/antonyarunga8-hub/Safari-tour-company-.git
cd Safari-tour-company-
npm ci
npm ci --prefix functions
npm ci --prefix admin
npm run dev
```

In a second terminal, add the safaris and the demo records:

```bash
npm run seed
```

| Open | Address |
|---|---|
| Website | http://127.0.0.1:5200 |
| Staff portal | http://127.0.0.1:5200/admin/ (demo accounts are in `scripts/seed-data.js`) |
| Emulator console | http://127.0.0.1:4200 |

On localhost everything uses the emulators and a demo project, so local work cannot reach live data. No settings file is needed. Settings for email and other services are explained in `functions/.env.example`.

| Command | What it does |
|---|---|
| `npm test` | Unit tests, then security rules and functions on emulators |
| `npm run test:e2e` | Browser, workflow and accessibility tests |
| `npm run lint` | Checks the functions code |
| `npm run build` | Builds the staff portal into `public/admin` |
| `npm run layout` | Copies the shared navigation and footer into every page |
| `npm run snapshots` | Takes every screenshot again into `assets/screenshots` |
| `npm run staging:prepare` | Makes and checks a copy for a staging project. Deploys nothing |

Stop `npm run dev` before running tests that start emulators. How to contribute is in the [development guide](docs/DEVELOPMENT.md).

```text
├── public/             Website, plus the built staff portal in public/admin
├── admin/              Staff portal source
├── functions/          Cloud Functions
├── assets/brand/       Logo files and brand guide
├── assets/screenshots/ Pictures of every screen
├── scripts/            Demo data, first administrator, page layout, staging, pictures
├── tests/              Unit, emulator and browser tests
├── docs/               Guides, architecture, decisions and audits
├── firestore.rules     Who may read which records
└── storage.rules       Who may read and add which files
```

## Security and privacy

- **Accounts:** Firebase Authentication. Staff roles are given by an administrator, only to verified accounts.
- **Access:** the security rules and functions decide, not the screen. Automated tests check allowed and refused access for every role.
- **Files:** supplier documents are private. Uploads are limited by type and size.
- **Personal data:** exports need a reason and are logged. Administrators can erase a person on request. Nothing is deleted automatically.
- **Secrets:** kept in untracked settings files or GitHub secrets. The Firebase web configuration in the code is public by design.
- **Production data:** local work uses emulators, and scripts refuse a live project unless it is named twice.

See [Security](docs/SECURITY.md) and [Data protection](docs/DATA-PROTECTION.md). Two-factor sign-in is not available. Please report a security problem privately to the repository owner, not in a public issue.

## Deployment

| Stage | What happens |
|---|---|
| Local | Firebase emulators with a demo project |
| Automated checks | Every pull request and every change to `main` is built and tested on GitHub. Nothing is deployed |
| Staging | The tools are ready. The separate Firebase project has still to be created: [staging guide](docs/STAGING.md) |
| Production | Firebase Hosting, Functions, Firestore and Storage. Started by hand only, with the owner's approval |

Merging does not deploy. This version has never been deployed. Going live needs the Firebase Blaze plan, a backup of the live data, checked live settings and a staging trial: [production readiness](docs/PRODUCTION-READINESS.md), [deployment plan](docs/DEPLOYMENT_AND_OPERATIONS_PLAN.md).

## Current status

| Feature | State |
|---|---|
| Website, bookings, quotes, CRM, CMS, suppliers, marketing calendar, team, tasks | ✅ Built and tested on emulators |
| Scheduled automation | ✅ Built and tested. The hourly clock has never run live |
| Email through SendGrid | 🔌 Built. Needs the owner's SendGrid account. Sends nothing until then |
| WhatsApp Business API | 🔌 Built, tested only with sample events. Needs a Meta business account. Writing by hand in the WhatsApp app works without it |
| Google sign-in | 🔌 Built. The live provider has not been checked. Email sign-in is tested |
| Posting to a Facebook Page | 🔌 Built, switched off. Needs a connected Page |
| Visit counting (analytics) | ⏸️ Built, switched off. Counts only visitors who agree, without an outside company |
| Payment records and refunds | ⏸️ Built, switched off. A record kept by staff. It moves no money |
| Online payment | ❌ Not available. Groundwork only, no provider chosen |
| Instagram and other networks | ❌ Not built. Posts are published by hand and recorded |
| Bulk email | ❌ Not built |
| Two-factor sign-in | ❌ Not built |

**Known limits.** Rooms and vehicles are not counted automatically. Private trip links stay valid until staff replace them. There is one database region, and live backups are not switched on yet.

**Waiting for the owner.** The Firebase plan and staging project, outside accounts, legal review of the policies, how long customer data is kept, and which [held-back business claims](docs/CLAIMS-REGISTER.md) are true. Everything open is in the [project register](docs/PROJECT-REGISTER.md).

## Roadmap

1. **Staging trial** on a separate Firebase project.
2. **First deployment**, after a backup, a legal review and the owner's approval.
3. **Connect services** one at a time: email, then Google sign-in, WhatsApp and Facebook.
4. **After launch:** App Check, two-factor sign-in, scheduled backups, planned library upgrades.
5. **Online payment**, once a provider and the deposit and refund rules are chosen.

None of these steps has a fixed date.

## Documents

| For | Read |
|---|---|
| Everything, by topic | [Document index](docs/README.md) |
| Sales, operations and WhatsApp | [Staff guide](docs/guides/STAFF-OPERATIONS.md) |
| Website editors | [Content guide](docs/guides/CONTENT.md) |
| Supplier team | [Supplier guide](docs/guides/SUPPLIERS.md) |
| Marketing | [Marketing guide](docs/guides/MARKETING.md) |
| Developers | [Development](docs/DEVELOPMENT.md), [architecture](docs/ARCHITECTURE.md) |
| Designers | [Brand guide](assets/brand/brand-guide.md) |

## License

The code is under the [MIT License](LICENSE), copyright © 2026 Antony Arunga. The Wild Safari Tours name and logo identify the business; please do not use them for another one.
