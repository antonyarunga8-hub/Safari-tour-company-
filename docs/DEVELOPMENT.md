# Development

Installation and commands are in the [README](../README.md#run-it-locally).

## Everyday work

| To change | Edit | Then |
|---|---|---|
| A website page | `public/*.html`, `public/assets/` | Reload |
| Header or footer | `scripts/layout/` | `npm run layout` |
| Staff portal | `admin/src/` | `npm run build`, and commit `public/admin` |
| A business rule | `functions/` | `npm run lint` and the tests. Restart the emulators after changing settings |
| Who may read something | `firestore.rules`, `storage.rules` | Add an allowed and a refused case to the tests |
| The logo | `assets/brand/` | Copy it to `public/assets/brand/`. See the [brand guide](../assets/brand/brand-guide.md) |

## Settings

None are needed locally. To try an outside service, copy `functions/.env.example` to `functions/.env.demo-wild-safari` and use the service's own test keys. Git ignores the file.

## Tests

`npm run test:unit` is quick and needs nothing else. `npm run test:emulator` and `npm run test:e2e` start the emulators, which need ports 4200, 4600, 4700, 5200, 5201, 8280, 9299, 9350, 9399 and 9499 and about 4 GB of free memory. If the computer is busy, open a pull request and let GitHub run them. See [testing](TESTING_AND_QA_STRATEGY.md).

## Screenshots

`npm run snapshots` takes all of them again. On a small computer, let GitHub do it:

```powershell
git push origin HEAD:refs/heads/screenshots/my-change
```

The **Screenshots** job commits the new pictures to that branch. Fetch it, merge it into yours, then delete it.

## Contributing

1. Branch from `main`, for example `feat/short-name`.
2. Keep changes small. Keep plain JavaScript on the website, and add no library without a clear need.
3. Use no invented customers, reviews, figures or claims. Test records belong in the emulator and are named "Demo".
4. Open a pull request. Merge only when the GitHub check is green and the owner agrees. Merging does not deploy.
