# Frontend and UX audit

| ID | Baseline finding | Outcome |
|---|---|---|
| U1 | Content hidden until JavaScript runs; blank page when it fails. | PENDING |
| U2 | `.grid-2/3/4` never set `display:grid`, so cards stack full-width on desktop. | PENDING |
| U3 | CSS variables `--surface`, `--primary`, `--secondary`, `--border`, `--surface-alt` are used but undefined. | PENDING |
| U4 | Classes such as `.section`, `.mb-4`, `.text-muted`, `.page-header`, `.back-to-top` have no styles. | PENDING |
| U5 | Dark navigation text over dark photos. | PENDING |
| U6 | Hamburger is a `div`: not focusable, no label. | PENDING |
| U7 | Contact and review labels are not tied to inputs; star rating is mouse-only; gallery items are not keyboard-operable. | PENDING |
| U8 | Focus outlines removed globally (`outline: none`). | PENDING |
| U9 | Booking dialog has no focus management or Escape. Dates allow the past. | PENDING |
| U10 | Images are 0.7–1.2 MB JPEGs at every size. | PENDING |
| U11 | No canonical, Open Graph, sitemap, robots, structured data or 404 page. | PENDING |
| U12 | "Free cancellation up to 30 days before" appears once; terms page missing. | PENDING |
| U13 | "Booking Request Confirmed!" implies availability that nobody has checked. | PENDING |
| U14 | End date is one day too long (a 7-day trip shows 8 calendar days). | PENDING |
