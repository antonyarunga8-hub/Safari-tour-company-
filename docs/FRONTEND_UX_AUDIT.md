# Frontend and UX audit

| ID | Baseline finding | Outcome |
|---|---|---|
| U1 | Content hidden until JavaScript runs; blank page when it fails. | Visible by default; only off-screen sections animate, and not with reduced motion |
| U2 | `.grid-2/3/4` never set `display:grid`, so cards stack full-width on desktop. | Fixed |
| U3 | CSS variables `--surface`, `--primary`, `--secondary`, `--border`, `--surface-alt` are used but undefined. | Defined, with dark-mode values |
| U4 | Classes such as `.section`, `.mb-4`, `.text-muted`, `.page-header`, `.back-to-top` have no styles. | Styled |
| U5 | Dark navigation text over dark photos. | White text over photos, solid bar elsewhere |
| U6 | Hamburger is a `div`: not focusable, no label. | Labelled button |
| U7 | Contact and review labels are not tied to inputs; star rating is mouse-only; gallery items are not keyboard-operable. | Labels tied to inputs; stars are radio buttons; gallery items are buttons |
| U8 | Focus outlines removed globally (`outline: none`). | Visible focus ring everywhere |
| U9 | Booking dialog has no focus management or Escape. Dates allow the past. | Focus kept inside and returned, Escape closes, earliest date is tomorrow |
| U10 | Images are 0.7–1.2 MB JPEGs at every size. | WebP at two sizes, 18 to 223 KB; originals kept |
| U11 | No canonical, Open Graph, sitemap, robots, structured data or 404 page. | Canonical, Open Graph, sitemap, robots and 404 added. No structured data yet. |
| U12 | "Free cancellation up to 30 days before" appears once; terms page missing. | Terms and privacy pages added. **They need legal review.** |
| U13 | "Booking Request Confirmed!" implies availability that nobody has checked. | "Request received. Your safari is not confirmed yet." |
| U14 | End date is one day too long (a 7-day trip shows 8 calendar days). | Corrected in pages, emails and server. **Owner to confirm.** |
