# Payments

**The website takes no money, and this system moves none.** Two parts exist: records that staff keep of money handled elsewhere, and tested groundwork for an online provider. No provider is connected.

## 1. Payment records: built, switched off

An administrator switches them on under Settings, "Payment records". Agree with your accountant first.

| Step | Who | What the server checks |
|---|---|---|
| Record money received | Sales | Amount, method, date not in the future. One reference counts once per method |
| Correct a wrong entry | Manager | A reason. The entry stays visible. Refused when the money was already refunded or promised back |
| Ask for a refund | Sales | Never more than was received, less what was returned or promised |
| Approve or decline | Another manager | Nobody approves their own request, except an administrator |
| Record a refund as sent | Manager | Needs an approved refund. **You send the money yourself** |
| Compare with a statement | Manager | Shows what matches, differs or is missing. Changes nothing, and does not keep the lines |

The balance of a booking is always worked out from the records. A payment never confirms a trip. Cancelling a paid trip creates a task to decide about a refund; no amount is suggested, because your cancellation terms decide it. A booking with payment records cannot be deleted. Every step is in the activity log.

Trips are priced in US dollars. For another currency, staff enter the dollar value that was agreed. The system does not convert.

## 2. Online payment: groundwork only

`functions/lib/onlinePayments.js` holds the rules that are the same for every provider, tested without one:

- a repeated report changes nothing;
- a report about an unknown payment is never accepted;
- another amount or currency waits for a person;
- a late "failed" cannot undo money that arrived.

The list of providers is empty. No page offers payment, and no web address accepts payment reports.

### Your decisions

1. The provider: one that serves a Kenyan business, pays out to your bank and supports what your guests use (cards, M-Pesa). Compare current fees yourself.
2. Deposit or full amount, when the balance is due, and the currency.
3. Refund rules. The website promises free cancellation up to 30 days before travel.

### What must be built once you choose

1. An adapter that creates a checkout and checks the provider's signature. The amount comes from the booking on the server, never from the browser. Card details stay on the provider's page.
2. A signed web address for reports, and a "Pay" button on the private trip page behind its own switch.
3. A daily comparison with the provider's list.
4. Tests in the provider's test mode, on a separate Firebase project: success, failure, abandoned, repeated, wrong signature, wrong amount, full and part refund, dispute, provider down.

Keys belong in Secret Manager. Test and live keys never share a project.

## Records

`payments`: bookingId, amount, currency, amountUsd, method, reference, receivedOn, status (`recorded`, `void`; later also `pending`, `failed`, `mismatch`).
`refunds`: bookingId, amountUsd, reason, status (`requested`, `approved`, `declined`, `paid`), who asked, decided and paid.
`paymentEvents`: provider reports already handled. Empty until a provider exists.

Written only by functions. Sales and managers read the first two. Nobody reads the third in a browser.
