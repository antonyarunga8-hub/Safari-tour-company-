# Payment architecture (design only)

**No payment code exists. The website takes no money and never says it did.** This page describes how to add a provider once the owner chooses one and approves the work.

## Decisions for the owner

1. Provider: one that serves a Kenyan business, pays out to your bank, and supports the methods your guests use (cards, M-Pesa). Compare current fees yourself; none are quoted here because they change.
2. Deposit or full amount, when the balance is due, and in which currency.
3. Refund rules. The website already promises free cancellation up to 30 days before travel, so refunds must honour that.

## Flow

1. Staff send a quote or confirm a booking. The price is already set by the server.
2. The customer presses "Pay" on their private trip page.
3. A Cloud Function creates a payment with the provider, using the amount stored on the booking. The browser never sends an amount.
4. The customer pays on the provider's own page. Card details never reach our site or database.
5. The provider calls a webhook. Only a call with a valid signature can mark a payment as received. The customer's return to our site proves nothing.

## Records

`payments/{provider_reference}`: bookingId, customerId, kind (deposit, balance, refund), amount, currency, status (created, pending, succeeded, failed, refunded, disputed), provider, providerReference, createdAt, updatedAt.
`paymentEvents/{provider_event_id}`: the event, stored before it is processed. The id makes a repeated event harmless.

Both are written only by functions. Sales may read them. The booking gets `amountPaid` and `balanceDue`, always recalculated from `payments`.

## Rules

- One idempotency key per attempt, so a double click cannot charge twice.
- Payment and booking status stay separate. A payment never confirms a trip by itself.
- Refunds need an administrator or manager, a reason and an activity log entry. The amount cannot exceed what was paid.
- A daily job compares our records with the provider's list and creates a task for every difference.
- Keys live in Secret Manager. Test and live keys are kept in separate projects.
- The feature has one switch, off by default.

## Tests before going live

Success, failure, abandoned payment, repeated webhook, wrong signature, wrong amount, refund, partial refund, dispute, and the provider being down. All in the provider's test mode, on a separate Firebase project.
