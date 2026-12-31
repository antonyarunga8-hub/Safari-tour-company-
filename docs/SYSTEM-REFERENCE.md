# System reference

## Architecture

```
Visitor ── public/ (plain JavaScript) ─┐                       ┌─ Firestore (rules decide reading)
Customer and supplier private pages ───┼─ Cloud Functions ─────┼─ Storage (rules decide reading)
Staff ──── public/admin (React) ───────┘  (every change)       ├─ SendGrid, WhatsApp (when configured)
                                          hourly scheduler ────┘
```

- Hosting serves `public/`. The portal source is `admin/`; `npm run build` writes it to `public/admin/`.
- Browsers read Firestore directly where rules allow. Almost every change goes through a function that checks the role, validates, and writes the activity log. The exceptions, checked by rules, are: a customer's own profile and review, review moderation, message status, the exchange rate, and marking a notification as read.
- On localhost every page uses the emulators and the project `demo-wild-safari`, never live data.

## Public pages

| Address | Purpose | Data |
|---|---|---|
| `/` | Home, offers, popular safaris | `packages`, `offers`, `reviews` |
| `/packages.html`, `/package-detail.html?slug=` | Catalogue, itinerary, extras, booking and quote dialog | `packages`, `reviews` |
| `/destinations.html`, `/destination.html?slug=` | Places | `destinations` |
| `/gallery.html`, `/reviews.html` | Photos and reviews | `gallery`, `reviews` |
| `/about.html`, `/contact.html`, `/faq.html` | Company, contact, questions | `teamProfiles`, `faqs`, `pages` |
| `/partners.html` | Supplier application | function |
| `/partner-documents.html#…` | Supplier's private page | functions |
| `/trip.html#…` | Customer's private trip page | functions |
| `/account.html`, `/login.html`, `/signup.html` | Customer account | own `bookings` |
| `/page.html?slug=` | Pages written by staff | `pages` |
| `/terms.html`, `/privacy.html`, `/404.html` | Policies and errors | |
| `/share/{safari,destination,page}/{slug}` | Link preview for social networks | function |
| `/sitemap.xml` | Search engines | function |

`?preview=1` shows unpublished content to signed-in website staff. Rules decide, not the address.

## Portal pages and roles

Administrators open everything. Managers open everything except Automation, Activity log and Settings.

| Page | Address | Roles |
|---|---|---|
| Dashboard, Tasks, Notifications, Team | `#dashboard`, `#tasks`, `#notifications`, `#team` | All staff |
| Reports | `#reports` | Manager |
| Bookings and quotes | `#bookings` | Sales. Operations may read and add trip information |
| Email delivery, Payment records | `#emails`, `#payments` | Manager |
| Inquiries, Leads, Customers, WhatsApp care | `#inquiries`, `#leads`, `#customers`, `#care` | Sales |
| Suppliers | `#suppliers` | Suppliers. Sales and operations read |
| Packages, Destinations, Pages, Gallery, Questions, Team profiles, Offers, Publishing, Reviews | `#packages` and so on | Content |
| Media library | `#media` | Content, marketing |
| Content calendar, Campaigns, Department | `#calendar`, `#campaigns`, `#department` | Marketing, marketing lead |
| Automation, Activity log, Settings | `#automation`, `#activity`, `#settings` | Administrator |

## Security and permissions

The role is in the signed-in person's token (`admin`, `roles`). Hiding a page is only for convenience; rules and functions decide.

| Action | Who |
|---|---|
| Quote, confirm, change or cancel a booking | Sales, manager |
| Add trip information | Operations, sales, manager |
| Merge customers, export customers, approve templates | Manager |
| Export leads | Sales, manager |
| Export bookings | Manager |
| Record a payment, ask for a refund | Sales, manager |
| Correct a payment, decide a refund, compare a statement | Manager |
| Post approved content to Facebook | Marketing lead, manager |
| Export newsletter addresses | Marketing lead, manager by role. The button is on the Settings page, so today only administrators see it |
| Approve marketing content | Marketing lead, manager |
| Publish website content | Content. Only managers when approval is switched on |
| Delete records, restore deleted content, erase a person, give access | Administrator |

## Collections

| Collection | Holds | Browser may read |
|---|---|---|
| `packages`, `gallery` | Safaris and photos | Everyone |
| `destinations`, `pages`, `faqs`, `teamProfiles`, `offers` | Website content | Everyone when published, else content staff |
| `reviews` | Reviews | Everyone when approved |
| `contentDrafts`, `contentRevisions`, `media` | Unpublished changes, earlier and deleted versions, photo rights | Content staff. Marketing reads media and its own versions |
| `bookings` | Requests, quotes, trips, history | The customer who made it, sales, operations |
| `bookingNotes`, `bookingTravellers` | Staff notes, traveller details | Sales, operations |
| `inquiries`, `customers`, `leads`, `interactions`, `conversations` (+ `messages`), `messageTemplates` | CRM and care | Sales |
| `emails` | What is known about each email we sent, never its text | Manager. Sales and operations: booking and customer emails. Suppliers: supplier emails |
| `emailContents`, `emailBlocks`, `whatsappStatuses` | Text waiting for another attempt; addresses that refused us; early WhatsApp reports | Nobody |
| `suppliers`, `bookingServices` | Partners and their work on trips | Suppliers, sales, operations |
| `supplierDocuments`, `supplierEvents` | Papers and history | Suppliers |
| `campaigns`, `contentItems` | Marketing | Marketing |
| `newsletterSubscribers` | Newsletter addresses | Marketing |
| `visitStats` | Daily visit totals | Marketing |
| `payments`, `refunds` | Money handled outside the system, as recorded by staff | Sales |
| `paymentEvents` | Reports of a future payment provider. Empty | Nobody |
| `tasks` | Work | The team named in the task |
| `notifications` | Personal alerts | That person |
| `staff` | Names, roles, functions | Staff |
| `users` | Customer accounts | That person, administrators |
| `settings/public`, `settings/site` | Exchange rate, contact details | Everyone |
| `settings/automation`, `settings/finance`, `settings/social`, `system/integrations` | Rules, switches and connection health | Staff |
| `automationRuns` | Results of each run | Manager |
| `auditLogs`, `customerMerges` | Who did what | Administrators |
| `accessKeys`, `rateLimits`, `submissionLocks`, search index | Internal | Nobody |

Managers can read everything their included roles can.

**Relationships.** `bookings.customerId` and `leads.customerId` point to `customers`. `leads.bookingId` points to the booking that created it. `bookingServices` joins `bookings` and `suppliers`. `contentItems.campaignId` points to `campaigns`, `dependsOnId` to another item. `tasks.relatedType` and `relatedId` point to whatever the task is about. Conversations use `wa_{phone digits}` as id.

## Functions

| Called by | Functions |
|---|---|
| Anyone, rate-limited | `createBooking`, `sendContactInquiry`, `subscribeNewsletter`, `submitSupplierApplication`, `countVisit` |
| Anyone with the private link | `getTrip`, `updateTrip`, `getSupplierRequest`, `answerSupplierRequest` |
| Sales | `sendQuote`, `tripLink`, `amendBooking`, `declineRequest`, `updateBooking` (operations: trip information only), `careMessage`, `logInteraction`, `recordPayment`, `refundAction` (ask) |
| Suppliers | `supplierContact`, `addSupplierDocument`, `reviewSupplierDocument` |
| Content | `contentAction` |
| Marketing | `campaignReport` |
| Marketing lead | `publishSocial` |
| By role of the record | `saveRecord`, `importStarter`, `exportRecords` |
| Manager | `mergeCustomers`, `voidPayment`, `refundAction` (decide), `reconcilePayments` |
| Administrator | `restoreContent`, `eraseCustomer`, `deleteRecord`, `setStaffAccess`, `setAdminRole`, `syncCrm`, `runAutomation` |
| Staff | `integrationStatus`, `emailAction` (the team the email belongs to; allowing a blocked address: manager) |
| Administrator | `checkConnections` |
| Anyone logged in | `signOutEverywhere` |
| Web addresses | `whatsappWebhook`, `emailWebhook` (signed calls only), `sitemap`, `share` |
| Database and storage events | `onBookingCreate`, `onBookingStatusChange`, `onInquiryCreate`, `onReviewCreate`, `onReviewUpdate`, `onReviewDelete`, `resizeImage`, `syncSearchIndex`, `auditInquiries`, `auditReviews`, `auditSettings` |
| Clock | `dailyAutomation`, every hour |

Problems come back as `invalid-argument` with the field name, `failed-precondition`, `permission-denied`, `not-found` or `resource-exhausted`, with a message written for the person. Anything unexpected is logged and answered with a general message.

## Automation register

The clock runs every hour. Scheduled website content is published hourly. Everything else runs once a day at the hour set on the Automation page, Nairobi time.

| Rule | What it does |
|---|---|
| Lead follow-up due | One task per person listing the leads to contact today |
| Quiet lead | Task when nobody touched an open lead for the set number of days |
| Quote follow-up, Quote ended | Tasks when a quote is unanswered or passes its last day |
| Trips | Tasks before departure and after return |
| Waiting conversation, Escalation, Conversation follow-up | Tasks for replies; an urgent one for a manager |
| Supplier documents, Supplier has not answered | Tasks before expiry, and a week after a request |
| Marketing deadlines | Tasks for content due without approval or to be posted today |
| Old customer data | Monthly review task. Nothing is erased automatically |
| Scheduled website content | Publishes approved drafts |
| Review request email | After a completed trip, if switched on and email is connected |
| Task email, Daily summary | Morning emails, and totals in the portal |

For every rule:

- **Pause:** each one can be paused, or all at once.
- **Repeats:** ids are built from the reason and date, so running twice creates nothing twice.
- **Failure:** one failing rule does not stop the others. A failed run is retried in the next two hours, then reported on the Automation page. Emails that the email service refuses count as a failure. Nobody gets the same daily email twice.
- **Record:** each run stores its results in `automationRuns`.

New requests, bookings and applications create their lead, task and notification at once, not on the clock.
