# Architecture audit

## Shape
- `public/`: static multi-page site, vanilla ES modules, Firebase Web SDK 10.12.0 from gstatic through an import map. No bundler.
- `admin/`: React 18 + Vite + Tailwind single-page app. Builds into `public/admin/`.
- `functions/`: Cloud Functions (2nd gen, CommonJS).
- `scripts/`: Admin SDK seed and admin-claim scripts.
- Firebase project `safari-tour-701eb`; the `dev`, `staging` and `production` aliases all point to it.

## Findings
| ID | Finding | Direction |
|---|---|---|
| A1 | One syntax error disables the whole public site, and nothing in the repository would catch it. | Syntax check, unit, rules and browser tests in CI. |
| A2 | Two divergent admin implementations. `npm run build` would overwrite the served one. | One source: `admin/` (React). See ADR-002. |
| A3 | Public site and admin do not share data. | Public site reads Firestore, with the static catalogue as fallback. |
| A4 | Navigation and footer are copied into 9 pages. | Keep static pages; a test enforces consistency. |
| A5 | `main.js` and `auth.js` import each other. | Shared helpers move to `ui.js`. |
| A6 | Hosting rewrites `/package/**` but pages use relative asset URLs, which break under a sub-path. | Root-relative URLs. |
| A7 | CI deploys to production on every push to `main`. It currently fails first at `npm ci` (no `functions/package-lock.json`) and would later fail because `firebase` is not installed. | Separate verification from a manually triggered deploy. See ADR-006. |
| A8 | `functions` targets Node 20, decommissioned by Google on 2026-10-30, so new deployments are refused. | Node 22 (supported to 2027-04-30). |
