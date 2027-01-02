# Business operations: audit and result

> Written for an earlier phase and kept as history. The current document is [FEATURE-COMPLETION-MATRIX.md](FEATURE-COMPLETION-MATRIX.md).

Audit of the merged upgrade (`327d328`) against the seven business areas, and what this branch adds. "Works" means tested on local emulators. **Nothing here has been deployed or tested on the live project.**

## Summary

| Area | Found in the audit | Now | Still blocked or missing |
|---|---|---|---|
| CRM | Bookings and inquiries only. No customer record, lead, follow-up, owner or contact history. | Works | Email sent from the portal to one customer |
| Content management | Packages, gallery and reviews. No destinations, pages, search text or versions. | Works | Header and footer menus, and the home page's middle sections, stay in the code |
| Suppliers | Nothing | Works | No supplier sign-in; no rate cards or payments |
| WhatsApp care | A link that opens a chat | Works by hand. Direct sending and receiving is written but **not connected**. | Meta business account |
| Marketing calendar | Nothing | Works, with a written eight-week plan | Posting to social networks and reading their statistics: not built |
| Marketing team | One administrator role | Works | No separate login screens per team |
| Automation | Two booking emails, switched off without a key | Works | Email needs SendGrid; the daily run needs deployment and the Blaze plan |

## How each area works

**CRM.** A contact message, booking or quote creates or finds the customer (matched by email, then phone) and opens a lead with a task to reply. Staff move leads through new, contacted, qualified, proposal, won and lost, set follow-up dates, assign owners and record calls, emails and meetings. A confirmed booking wins its lead. Merging two existing customers is not built.

**Content.** Destinations and pages are drafts until published. Every save keeps the earlier version, which can be restored. Each has its own search title and description, and `/sitemap.xml` lists what is published. Built-in pages keep their original text until staff publish a change. Text accepts headings, lists, bold and links, never HTML.

**Suppliers.** Applications come from the "Work With Us" page or are added by staff. Verification needs registration, licence, insurance and references, plus a site visit for lodges; activation also needs an agreement and agreed rates. The server refuses skipped steps and expired documents. Documents are private to the supplier team. Only active suppliers can be requested for a booking, and a guide or vehicle cannot be confirmed twice for the same dates.

**WhatsApp.** Staff write from a template, open it in WhatsApp, then press "I sent this". The portal labels these messages "Recorded by staff". When Meta credentials are added, a "Send now" button appears, customer messages arrive by themselves, and delivery states come from Meta. Meta allows free text only within 24 hours of the customer's last message; approved template messages outside that window are not built.

**Marketing.** Each item has a campaign, channel, date, owner, brief, caption, photo needs and link. Someone other than the author, with the marketing lead role, must approve it. Changing approved text cancels the approval. Publishing needs the address of the live post. Reach, clicks and spend are typed in; website leads and won bookings are counted from the campaign links.

The eight-week plan holds 2 campaigns and 40 drafts about the six real safaris. It contains no invented customers, prices or offers. It is added only when a marketer asks for it, as drafts.

**Team.** Five roles, combined as needed:

| Role | Opens |
|---|---|
| Sales and care | Bookings, inquiries, leads, customers, WhatsApp; reads suppliers |
| Supplier manager | Suppliers, their documents and booking services |
| Content editor | Packages, destinations, pages, gallery, reviews |
| Marketer | Calendar and campaigns |
| Marketing lead | The same, plus approval |

Administrators can do everything, and only they can delete records, manage access, or change automation and contact details. The server and database rules enforce this, not just the menu.

**Automation.** Every day at 06:00 Nairobi time the server creates tasks for due follow-ups, quiet leads, unanswered quotes, coming departures, finished trips, waiting customers, expiring supplier documents and late content. The same reason never creates two tasks. It then emails each person their due tasks. Every run is listed in the portal with its result, including failures. A review request email exists and is off until an administrator turns it on.

## No dummy data on the live site

- Demo people, bookings and staff are written only to the local emulator. The seed script refuses to write them to a live project.
- Starter templates, destinations and the marketing plan are real working text, added on request, always unpublished.
- Unconnected services say "not connected" and never report success.
- Older testimonials and company claims were on the site. They are now held back until the owner confirms them, in [CLAIMS-REGISTER.md](CLAIMS-REGISTER.md). See also [PRODUCTION_READINESS_ASSESSMENT.md](PRODUCTION_READINESS_ASSESSMENT.md).

Pictures of every screen: [screenshots](../assets/screenshots/README.md).
