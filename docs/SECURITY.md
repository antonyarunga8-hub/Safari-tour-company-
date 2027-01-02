# Security

How the system protects itself today. The faults found in the old version are in the [security audit](SECURITY_AUDIT.md), and open risks in the [project register](PROJECT-REGISTER.md#security-risks-still-open).

| Topic | How it works |
|---|---|
| Accounts | Firebase Authentication with email and password. Google is built, not checked live. There is no two-factor sign-in |
| Roles | Administrator, manager, sales, operations, suppliers, content, marketing and marketing lead. Only an administrator gives a role, to a verified account. Removing one ends access within an hour |
| Records | [`firestore.rules`](../firestore.rules) refuses whatever is not allowed. Most collections cannot be written from a browser at all |
| Files | [`storage.rules`](../storage.rules): photos can be opened by anyone, supplier documents only by the supplier team. Images and papers under 10 MB. SVG uploads are refused because they can hold scripts |
| Public forms | Validated on the server, limited in number, with a trap field for robots. App Check is supported but off |
| Private links | Customers and suppliers open their page with a long random key. Staff can replace a link |
| Webhooks | Calls from Meta and SendGrid are accepted only with a valid signature |
| Pages | Cannot be shown inside another site's frame. See the headers in [`firebase.json`](../firebase.json) |
| Record of actions | Changes, exports and access are written to the activity log |

## Secrets

Keys belong in `functions/.env.<project>` or in GitHub secrets. Git ignores those files. Never put them in code, chat, issues or screenshots. The Firebase web configuration in the website is not a secret: it names the project, and the rules protect the data.

## Working safely

- Tests and local work use emulators only.
- Scripts that can write to a real project need its name twice: `--project ID --confirm ID`.
- Never loosen a rule to make a test pass.
- Never copy live customer records to staging or a test computer.

## Reporting a problem

Write privately to the repository owner. Please do not open a public issue for a security fault.
