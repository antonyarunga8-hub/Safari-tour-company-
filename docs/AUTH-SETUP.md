# Logging in

**State: tested in the emulator. The live providers have not been checked or changed.**

| Need | How it works |
|---|---|
| Customers: email and password | Sign up, email verification, log in, log out, password reset |
| Customers: Google | Button on the log-in and sign-up pages. Works once the provider is on; until then visitors read "not available right now" |
| Both ways into one account | My Trips, "How you log in": connect Google or add a password. Trips and roles stay with the account |
| Lost phone | "Log out on every device". Other devices stop within an hour, when their token ends |
| Staff | The portal asks for email and password. Somebody who only uses Google first adds a password on My Trips |
| Staff access | Comes only from roles an administrator gives to a verified account. A Google login gives none. Taking a role away ends the person's sessions within an hour |

There is no two-factor login. It needs a paid upgrade (Identity Platform), so it is your decision. Until then, administrators should use long unique passwords.

## Check in the Firebase console (owner)

1. Authentication, Sign-in method: Email/Password on. Turn Google on only when you want it, and choose the support address people will see.
2. Settings, User account linking: keep "Link accounts that use the same email".
3. Settings, Authorized domains: your website's domain, and nothing you do not know.
4. Templates: sender name and reply address of the verification and reset emails.
5. Then log in both ways on the live site, reset a password, and try `/admin/` with a customer account. It must be refused.

Changing these affects real users at once, so nothing here changes them for you.
