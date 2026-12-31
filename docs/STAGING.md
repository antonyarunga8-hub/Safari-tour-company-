# Staging: a trial run before going live

Staging is a second Firebase project with its own address, database, files and accounts. You can try everything there without touching the live site.

**State: the tools are ready and tested on a computer. No staging project exists yet, and nothing has been deployed.**

## Part 1: what you do

Only you can do this part, because it creates a project and can cost money.

1. Open the [Firebase console](https://console.firebase.google.com) and create a **new** project, for example `wild-safari-staging`. Do not open `safari-tour-701eb`. Google Analytics is not needed.
2. Move the new project to the **Blaze** plan and set a **budget alert**. Functions and Storage need this plan. A trial with a few testers uses little, but check Google's current prices. An alert sends a warning; it does **not** stop spending.
3. **Firestore Database**: create it in production mode. First look up the location of the live database, and choose the same one. The location cannot be changed later.
4. **Storage**: press Get started, in production mode. Use the same location if it is offered.
5. **Authentication**: turn on Email/Password. Turn on Google as well if you want to try it.
6. **Project settings, Your apps**: add a **Web app**. Firebase then shows a block called `firebaseConfig`.
7. In the project folder, copy the example file and fill in the six values from that block:
   ```powershell
   Copy-Item staging.config.example.json staging.config.json
   ```
   Git ignores the new file. These values identify a project and are not passwords. Leave out `measurementId`.

Do not copy customers, bookings or any other live data into staging.

## Part 2: deploy to staging

Sign in once with the account that owns the staging project:

```powershell
npx firebase login
```

Make and check the copy. This deploys nothing:

```powershell
npm run staging:prepare
```

Deploy it:

```powershell
npm run staging:deploy
```

The first deployment of functions to a new project can fail while Google sets up its permissions. Wait a few minutes and run the same command again.

### How production is kept safe

- `staging:deploy` always names the staging project, and works on a copy in `.staging/`.
- It stops if any value in `staging.config.json` belongs to the live project, or if the copy still names the live project anywhere.
- The old shortcuts `dev` and `staging` pointed at the live project. They are gone.
- `npm run deploy` still means **production**. Do not use it for staging.

Staging pages show a red "Test site" label and ask search engines to stay away. Anyone who knows the address can still open them.

## Part 3: fill it

These commands need the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install). Replace `YOUR-STAGING-ID` with the project ID, twice in each command.

```powershell
gcloud auth application-default login
```

Add the safaris and gallery. It adds no customers, bookings or reviews:

```powershell
npm run seed -- --project YOUR-STAGING-ID --confirm YOUR-STAGING-ID
```

Sign up on the staging website, open the verification email, then make that account the administrator:

```powershell
npm run setup-admin -- person@example.com --project YOUR-STAGING-ID --confirm YOUR-STAGING-ID
```

Sign out and in again afterwards.

## Part 4: test

Use your own name with "TEST" in it, and an email address and phone number you own. Write down the date and result of each step. A step counts as passed only when somebody has done it.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Open the home page, safaris and one safari on a phone and a computer | Pictures and prices load, "Test site" shows | |
| 2 | Send a booking request | A reference appears; the request is in `/admin/` with a task | |
| 3 | Send a contact message, a newsletter sign-up and a partner application | Each appears in the portal | |
| 4 | Sign up, verify the email, log in, reset the password | All work | |
| 5 | Log in with Google, if you turned it on | My Trips opens | |
| 6 | Open `/admin/` with a customer account | "Access not granted" | |
| 7 | Give a second account one role under Team, then log in as that person | Only that team's pages show | |
| 8 | Make a quote, confirm the booking, open the customer's private trip link | The link starts with the staging address and shows the trip | |
| 9 | Upload a photo | It appears, and a smaller copy is made | |
| 10 | Change a page's text, publish it, then restore the older version | The website follows | |
| 11 | Open `/sitemap.xml` | A list of pages | |
| 12 | Wait past the hour you set under Automation | A run is listed. **This is the first real test of the schedule** | |
| 13 | Erase the test customer | The customer's details are gone | |
| 14 | Look at the function logs in the console | No unexplained errors | |
| 15 | Export the staging database and import it again | The records are back | |
| 16 | Hosting, release history, Rollback, then deploy again | Both work | |

Step 15 is where you practise the backup. See [the deployment plan](DEPLOYMENT_AND_OPERATIONS_PLAN.md) for the commands, with the staging project ID in place of the live one.

### Email, WhatsApp and Facebook

Without settings, staging sends none of these. Test them later, one at a time, and only with your own address and number. Put the settings in `functions/.env.YOUR-STAGING-ID`, which Git ignores, then run `npm run staging:deploy` again. **From then on staging sends real messages.** Use separate test keys, not the live ones.

## What staging cannot prove

- That the live project has the right plan, settings, permissions and sign-in options. Check those separately.
- That existing live data works with the new version. Staging starts empty.
- How the site behaves with many visitors.

## Afterwards

Keep staging for trying later changes, or delete the project in the Firebase console to end its costs. Deleting a project is permanent, so check its name first.
