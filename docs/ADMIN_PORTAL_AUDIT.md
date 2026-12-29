# Admin portal audit

| ID | Baseline finding | Outcome |
|---|---|---|
| AD1 | Served page is hand-written and vulnerable to stored XSS. | Replaced by the React portal |
| AD2 | Portal renders for any signed-in user. | "Access not granted" screen; no data is requested |
| AD3 | Email allow-list and `users.role` treated as admin in the UI. | Signed `admin` claim only |
| AD4 | Booking delete and all inquiry updates are denied by rules. | Deletes through `deleteRecord`; inquiry status allowed by rules |
| AD5 | Any status can move to any other (for example cancelled → completed). | Only valid steps are offered, and the server enforces them |
| AD6 | New packages default to a 4.8 rating and 12 reviews that do not exist. | Defaults removed; ratings come from approved reviews and rules refuse edits |
| AD7 | Images by URL only; no upload. | Upload, with type and size checks |
| AD8 | No pagination; load errors are never shown. | Paging, search and filters; failures shown as failures |
| AD9 | "Firebase Live", "Blaze Active" and "Healthy" are static text. | Removed. Localhost shows "Demo data". |
| AD10 | No audit log and no way to manage admins. | Activity log and access management |
| AD11 | CSV export allows spreadsheet formula injection and breaks on `#`. | Cells neutralised, file built as a Blob |
| AD12 | Detail modal keeps showing stale data after an update. | The dialog follows live data |

Added as well: quote pricing, private staff notes, upcoming departures, package description and inclusions, photo editing, KES rate, newsletter export, password reset, keyboard-operable dialogs, support for bookings saved in older formats.

Business screens were added later; see [BUSINESS_OPERATIONS_AUDIT.md](BUSINESS_OPERATIONS_AUDIT.md).

Limits: whole collections are loaded and paged on screen; a removed person keeps access for up to an hour; deleting a record does not delete its uploaded photo.
