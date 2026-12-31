# Data protection notes

These are working notes, not legal advice. **Nothing here says the business complies with the Kenyan Data Protection Act, 2019 or any other law.** A qualified adviser has to decide that.

## Personal data held

| Data | Where | Who can read it |
|---|---|---|
| Name, email, phone, dates, requests | `bookings`, `customers`, `leads`, `inquiries` | Sales, managers, administrators. Operations: bookings only |
| Traveller names, nationality, **health, diet and access needs**, emergency contact | `bookingTravellers` | Sales, operations, managers, administrators |
| Messages and contact notes | `conversations`, `interactions` | Sales, managers, administrators |
| Supplier contacts and licences | `suppliers`, `supplierDocuments`, Storage | Supplier team, managers, administrators. Sales and operations: not the documents |
| Newsletter addresses | `newsletterSubscribers` | Marketing |
| Payments and refunds written down by staff: amount, date, bank or M-Pesa reference, reason | `payments`, `refunds` | Sales, managers, administrators |
| Website visits, as daily totals without anything about a person | `visitStats` | Marketing, managers, administrators |
| Record of each automatic email: address, subject, result. The text only until it is accepted, 14 days at most | `emails`, `emailContents` | Sales and operations, or the supplier team; managers, administrators. The text: nobody |
| Accounts | Firebase Authentication, `users` | That person, administrators |
| Tasks and notices about a person | `tasks`, `notifications` | The team the task belongs to |
| Merged duplicate profiles, kept so a mistake can be undone | `customerMerges` | Administrators |
| Website reviews | `reviews` | Approved ones: everyone. Others: content team |

## What the system does

- Server checks on every read and change, and an activity log without customer names or phone numbers.
- Marketing sees totals and newsletter addresses, never customer records.
- Exports need a reason and are logged. Only managers and administrators export customers and bookings, which include contact details. Sales can export leads, which hold names only.
- **Erase on request** removes a person's profile, profiles merged into it, leads, messages, inquiries, notes, tasks, email records, traveller details and newsletter address. Reviews stay under the name "Traveller", so check their text yourself. Closed bookings stay for the accounts without a name or contact details.
- Payment and refund records stay for the accounts after an erasure, without notes and reasons. The bank reference stays, and may contain a name if staff typed one.
- Website visits are counted only when an administrator switched it on and the visitor agreed. See [VISITOR-COUNTING.md](VISITOR-COUNTING.md).
- An optional monthly task lists inactive profiles. No period is set, and nothing is erased automatically.
- Marketing agreement is recorded per customer.
- Private links hold a long random key after `#`, so it is not sent to server logs. Anyone who gets the link can open the page. Staff can replace a customer's link, which ends the old one. Links do not end by themselves. Traveller details are no longer shown there once the trip starts.

## Decisions that need the owner and a legal adviser

1. Whether the business must register with the Office of the Data Protection Commissioner.
2. How long to keep enquiries, bookings, traveller details, supplier papers and logs. Tax law may set a minimum for bookings.
3. The legal basis for health and children's data, and whether separate consent is needed.
4. Data is stored by Google, and possibly by SendGrid and Meta, outside Kenya. Check the transfer rules and the providers' agreements.
5. The privacy policy and booking terms. Their promises were not changed. The privacy policy now also mentions traveller details and supplier documents, because the site collects them.
6. What to do, and whom to tell, if data leaks.

## Not automatic yet

- Traveller details are not removed after a trip. Use **Erase on request** or agree a period first.
- Erasing a person does not delete their website account. They can ask, and an administrator deletes it in the Firebase console, together with their record in the `users` collection.
- If staff corrected an email address, a newsletter entry under the old address is not found by **Erase on request**. Ask the person which addresses they used.
- A newsletter subscriber without a customer profile is removed in the Firebase console.
- Backups keep erased data until they expire.
