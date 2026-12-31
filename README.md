# Wild Safari Tours 🦁

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Firebase](https://img.shields.io/badge/Firebase-Serverless-FFCA28?style=flat&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![HTML5/CSS3](https://img.shields.io/badge/Frontend-HTML5%20%2F%20CSS3-E34F26?style=flat&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/)

A modern, premium safari tour website and operating system: bookings, customers, WhatsApp care, suppliers, content, marketing and team tasks. Powered by a serverless Firebase backend and a lightweight vanilla HTML/CSS/JS frontend.

---

##  Safari Tour Application Showcase & Gallery

<table width="100%">
  <tr>
    <td width="50%" align="center">
      <b>🦁 African Lion Pride</b><br><br>
      <img src="public/assets/images/lion-pride.jpg" alt="Lion Pride Safari" width="100%">
      <br><sub>Wildlife game drives & predator tracking</sub>
    </td>
    <td width="50%" align="center">
      <b>🐘 Kilimanjaro Elephants</b><br><br>
      <img src="public/assets/images/elephant-kilimanjaro.jpg" alt="Elephant Kilimanjaro" width="100%">
      <br><sub>Amboseli national park scenic tours</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>🌅 Wildebeest Migration</b><br><br>
      <img src="public/assets/images/wildebeest-migration.jpg" alt="Wildebeest Migration" width="100%">
      <br><sub>Maasai Mara annual migration packages</sub>
    </td>
    <td width="50%" align="center">
      <b>🏖️ Zanzibar Beach Extension</b><br><br>
      <img src="public/assets/images/zanzibar-beach.jpg" alt="Zanzibar Beach" width="100%">
      <br><sub>Tropical coastal holiday packages</sub>
    </td>
  </tr>
  <tr>
   
  </tr>
</table>

---

## 🛠️ Tech Stack

- **Website:** Vanilla HTML5, CSS3, JavaScript (ES6+)
- **Staff portal:** React 18, Vite, Tailwind CSS
- **Backend:** Firebase (Authentication, Firestore, Storage, Cloud Functions)

## 📋 Prerequisites

- [Node.js](https://nodejs.org/) 22 or higher
- Java 17 or higher, for the Firebase emulators
- Google Chrome, for the browser tests

## 🔧 Run it locally

```bash
git clone https://github.com/antonyarunga8-hub/Safari-tour-company-.git
cd Safari-tour-company-
npm install
npm install --prefix functions
npm install --prefix admin
npm run dev
```

In a second terminal, add the demo data:

```bash
npm run seed
```

- Website: http://127.0.0.1:5200
- Staff portal: http://127.0.0.1:5200/admin/ (demo accounts are in `scripts/seed-data.js`)
- Emulator console: http://127.0.0.1:4200

Local work uses emulators and a demo project. It never touches live data.

## ✅ Commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests, then rules and functions tests on emulators |
| `npm run test:e2e` | Browser, workflow and accessibility tests |
| `npm run lint` | Checks the functions code |
| `npm run layout` | Copies the shared navigation and footer into every page |
| `npm run staging:prepare` | Makes and checks a copy for the staging project. Deploys nothing. See [docs/STAGING.md](docs/STAGING.md) |
| `npm run snapshots` | Takes JPEG pictures of every screen into `docs/snapshots` |
| `npm run build` | Builds the staff portal into `public/admin` |

## 📚 Guides

| For | Read |
|---|---|
| What works and what does not | [Feature matrix](docs/FEATURE-COMPLETION-MATRIX.md), [acceptance report](docs/ACCEPTANCE-REPORT.md) |
| Sales, operations and WhatsApp | [Staff guide](docs/guides/STAFF-OPERATIONS.md) |
| Website editors | [Content guide](docs/guides/CONTENT.md) |
| Supplier team | [Supplier guide](docs/guides/SUPPLIERS.md) |
| Marketing | [Marketing guide](docs/guides/MARKETING.md), [eight-week calendar](docs/EIGHT-WEEK-CALENDAR.md) |
| Developers | [System reference](docs/SYSTEM-REFERENCE.md), [testing](docs/TESTING_AND_QA_STRATEGY.md) |
| The owner, before going live | [Project register](docs/PROJECT-REGISTER.md), [staging trial](docs/STAGING.md), [production readiness](docs/PRODUCTION-READINESS.md), [data protection](docs/DATA-PROTECTION.md), [integrations](docs/INTEGRATION-REGISTER.md) |

Stop `npm run dev` before running the tests that start emulators.

## 📁 Project Structure

```text
├── public/             # Website, plus the built staff portal in public/admin
├── admin/              # Staff portal source
├── functions/          # Cloud Functions
├── scripts/            # Demo data, first administrator, shared page layout
├── tests/              # Unit, emulator and browser tests
├── docs/               # Audits, decisions, operations, and pictures of every screen in docs/snapshots
├── firestore.rules     # Database access rules
└── storage.rules       # File access rules
```

## 🚀 Deployment

Merging does not deploy. Read [docs/PRODUCTION-READINESS.md](docs/PRODUCTION-READINESS.md), then follow [docs/DEPLOYMENT_AND_OPERATIONS_PLAN.md](docs/DEPLOYMENT_AND_OPERATIONS_PLAN.md).

## 📜 License

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 Antony Arunga.
