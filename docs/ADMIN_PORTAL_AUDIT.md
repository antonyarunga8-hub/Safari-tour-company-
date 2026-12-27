# Admin portal audit

| ID | Baseline finding | Outcome |
|---|---|---|
| AD1 | Served page is hand-written and vulnerable to stored XSS. | PENDING |
| AD2 | Portal renders for any signed-in user. | PENDING |
| AD3 | Email allow-list and `users.role` treated as admin in the UI. | PENDING |
| AD4 | Booking delete and all inquiry updates are denied by rules. | PENDING |
| AD5 | Any status can move to any other (for example cancelled → completed). | PENDING |
| AD6 | New packages default to a 4.8 rating and 12 reviews that do not exist. | PENDING |
| AD7 | Images by URL only; no upload. | PENDING |
| AD8 | No pagination; load errors are never shown. | PENDING |
| AD9 | "Firebase Live", "Blaze Active" and "Healthy" are static text. | PENDING |
| AD10 | No audit log and no way to manage admins. | PENDING |
| AD11 | CSV export allows spreadsheet formula injection and breaks on `#`. | PENDING |
| AD12 | Detail modal keeps showing stale data after an update. | PENDING |
