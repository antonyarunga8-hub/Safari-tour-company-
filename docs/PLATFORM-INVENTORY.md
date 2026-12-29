# Platform inventory

What exists on `feat/phase-3-platform-completion`. Pages, functions, collections and permissions are listed in [SYSTEM-REFERENCE.md](SYSTEM-REFERENCE.md), and the state of each feature in [FEATURE-COMPLETION-MATRIX.md](FEATURE-COMPLETION-MATRIX.md).

| Part | Where |
|---|---|
| Website | `public/*.html`, `public/assets/` |
| Shared header and footer | `scripts/layout/`, copied by `npm run layout` |
| Staff portal | `admin/src/` (built into `public/admin/`) |
| Business rules | `functions/bookings.js`, `customers.js`, `suppliers.js`, `content.js`, `operations.js`, `index.js` |
| Record definitions and validation | `functions/lib/records.js`, `functions/lib/fields.js` |
| Roles | `functions/lib/access.js` |
| Automation | `functions/lib/automation.js` |
| Starter content | `functions/data/` |
| Access rules | `firestore.rules`, `storage.rules` |
| Tests | `tests/unit`, `tests/emulator`, `tests/e2e` |
| Tools | `scripts/seed-data.js`, `setup-admin.js`, `capture-snapshots.js`, `sync-layout.js` |
| Checks on every pull request | `.github/workflows/` |

Frameworks were not changed: plain JavaScript for the website, React and Vite for the portal, Firebase for everything behind them. No package was added or upgraded in phase 3.
