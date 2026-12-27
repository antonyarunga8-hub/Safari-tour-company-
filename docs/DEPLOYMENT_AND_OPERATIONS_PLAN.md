# Deployment and operations plan

Nothing has been deployed. Every command below that names `safari-tour-701eb` changes production.

## Before the first deployment

1. Blaze plan active, with a budget alert. Cloud Functions need it.
2. Firestore and Storage created in the console. Note the Firestore location; it cannot be changed.
3. Email/password and Google sign-in enabled, and the site's domain listed under authorised domains.
4. **See what is live now.** Save the current rules and any documents:
   ```powershell
   npx firebase firestore:indexes --project safari-tour-701eb
   ```
   Copy the current Firestore and Storage rules from the console to a file. You need them to roll back.
5. If Firestore holds data, export it first (needs a bucket you own):
   ```powershell
   gcloud firestore export gs://YOUR-BACKUP-BUCKET/before-upgrade --project safari-tour-701eb
   ```
6. Create `functions/.env.safari-tour-701eb` from `.env.example`. Git ignores it.

## Deploy by hand

Order matters: the new website cannot send bookings without the functions.

```powershell
npm ci
npm ci --prefix functions
npm ci --prefix admin
npm run build
npm test
npx firebase login
npx firebase deploy --only "firestore,storage" --project safari-tour-701eb
npx firebase deploy --only functions --project safari-tour-701eb
```

Add the packages and gallery. This only creates documents that are missing. It needs Google application credentials (`gcloud auth application-default login`):

```powershell
npm run seed -- --project safari-tour-701eb --confirm safari-tour-701eb
```

Publish to a temporary address, check it, then go live:

```powershell
npx firebase hosting:channel:deploy preview --expires 1d --project safari-tour-701eb
npx firebase deploy --only hosting --project safari-tour-701eb
```

The preview uses the **live** database. Between deploying the rules and the website, the old site cannot store bookings (its scripts are already broken, so nothing is lost).

Make the first administrator after that person has signed up and verified their email:

```powershell
npm run setup-admin -- person@example.com --project safari-tour-701eb --confirm safari-tour-701eb
```

## Deploy from GitHub

Run **Deploy to Firebase** in the Actions tab and type the project ID. It needs the `FIREBASE_SERVICE_ACCOUNT` secret with rights to deploy functions, rules, indexes and hosting; add `SENDGRID_API_KEY`, `ADMIN_EMAIL` and `MAIL_FROM` when email is set up. Add required reviewers to the `production` environment. **This workflow has not been run.** The old `FIREBASE_TOKEN` secret is no longer used.

## Check after deploying

1. Home, packages and one safari page load with no console errors.
2. Send a booking request. A reference appears, and the request appears in `/admin/`.
3. Send a contact message and a newsletter sign-up.
4. Sign up, verify the email, log in with email and with Google, open My Trips.
5. A customer account opening `/admin/` sees "Access not granted".
6. Upload a photo in the portal, then delete the test records.

## Roll back

| Part | How |
|---|---|
| Website | Hosting console → release history → Rollback. Immediate. |
| Rules | Rules console → history → earlier version. **The old rules let anyone write bookings.** |
| Functions | `git checkout <commit>`, then deploy functions |
| Data | `gcloud firestore import` from the export. It overwrites documents with the same ID. |

Roll back website and rules together: the old website writes directly, which the new rules refuse. Prefer fixing forward.

## Running it

- **Expiry policy:** add Firestore TTL policies on `expireAt` for `rateLimits` and `submissionLocks`. The code already ignores expired records; the policy removes them.
- **Backups:** schedule a daily Firestore backup in the console and test one restore.
- **Alerts:** a Cloud Monitoring alert on function errors, and one on "Rate limit reached" in the logs.
- **Email failures:** bookings store `notifications.customer`. `failed` means contact that customer by hand.
- **Losing an administrator:** another administrator removes them under Settings; access ends within an hour.
- **Privacy requests:** delete the person's bookings, inquiries and reviews in the portal, and their account and subscription in the console.
