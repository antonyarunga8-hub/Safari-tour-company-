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
| Accounts | Firebase Authentication, `users` | That person, administrators |

## What the system does

- Server checks on every read and change, and an activity log without customer names.
- Marketing sees totals and newsletter addresses, never customer records.
- Exports need a reason and are logged.
- **Erase on request** removes a person's profile, leads, messages, notes, traveller details and newsletter address. Closed bookings stay for the accounts without a name or contact details.
- An optional monthly task lists inactive profiles. No period is set, and nothing is erased automatically.
- Marketing agreement is recorded per customer.
- Private links hold a long random key after `#`, so it is not sent to server logs. Anyone who gets the link can open the page.

## Decisions that need the owner and a legal adviser

1. Whether the business must register with the Office of the Data Protection Commissioner.
2. How long to keep enquiries, bookings, traveller details, supplier papers and logs. Tax law may set a minimum for bookings.
3. The legal basis for health and children's data, and whether separate consent is needed.
4. Data is stored by Google, and possibly by SendGrid and Meta, outside Kenya. Check the transfer rules and the providers' agreements.
5. The privacy policy and booking terms. Their promises were not changed. The privacy policy now also mentions traveller details and supplier documents, because the site collects them.
6. What to do, and whom to tell, if data leaks.

## Not automatic yet

- Traveller details are not removed after a trip. Use **Erase on request** or agree a period first.
- Erasing a person does not delete their website account. They can ask, and an administrator deletes it in the Firebase console.
- Backups keep erased data until they expire.
