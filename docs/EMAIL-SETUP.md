# Email setup

**State: built and tested against a stand-in, not connected.** No real email has been sent or received by this system.

## What the system does

Every automatic email has a record on the **Email delivery** page (managers) and on its booking or supplier (the teams).

| Shown as | What is really known |
|---|---|
| Handed over | SendGrid accepted it. Nothing is known about arrival |
| Delivered | SendGrid reported that the other mail server took it. It can still be in the spam folder |
| Delayed, Refused for now | The other server asked to wait or refused this time |
| Did not arrive, Reported as spam | Final. The team gets a task, and the address is not written to again until a manager allows it |
| Will be tried again | SendGrid could not take it. Four more attempts: after 5 minutes, 1, 4 and 12 hours, checked by the hourly job |
| Not sent | SendGrid refused it, the attempts ran out, or the address is blocked. The team gets a task |

- The same reason (for example "quote 2 for this booking") is never accepted twice, so a repeated event does not write to a customer twice. One exception: if the connection breaks before SendGrid answers, a second copy may be sent.
- The text is deleted when SendGrid accepts the email, and after 14 days in any case, because it can hold a private link.
- Opens and clicks are not tracked. Click tracking would pass a customer's private link through another service.
- Erasing a customer also removes the records of emails to them.

## Connect it (owner)

1. In SendGrid, verify your domain (best) or one sender address.
2. Create an API key that may only send mail ("Mail Send").
3. On your own computer add to `functions/.env.safari-tour-701eb`: `SENDGRID_API_KEY`, `MAIL_FROM` (the verified address), `ADMIN_EMAIL` (where team alerts go). Never paste them into chat or source files.
4. Deploy the functions. The output prints the address of `emailWebhook`.
5. In SendGrid open Settings, Mail Settings, Event Webhook. Enter that address, choose Processed, Deferred, Delivered, Bounced, Dropped and Spam Reports, switch on **Signed Event Webhook**, and save. Copy the public key into `SENDGRID_WEBHOOK_PUBLIC_KEY` and deploy once more.
6. For deployment through GitHub, add the same four names as repository secrets.

SendGrid may charge for its plan. Choose it yourself; nothing here signs you up.

## Prove it works

1. Automation page, **Check now**: SendGrid must accept the key.
2. Send a message through the contact form with your own address. The email must arrive, and its record must change from Handed over to Delivered.
3. Repeat with an address that does not exist on your own domain. It must show Did not arrive and create a task.

Until all three work, treat email as not connected.
