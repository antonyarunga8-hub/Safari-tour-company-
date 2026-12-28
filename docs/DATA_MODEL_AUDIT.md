# Data model audit

## Baseline mismatches
| Collection | Written by public site | Expected by Functions, admin, seed |
|---|---|---|
| bookings | `contactName`, `contactEmail`, `contactPhone`, `startDate`; `packageId` like `pkg-1` | `customer.{name,email,phone}`, `travelDates`; `packageId` like `package-serengeti-explorer` |
| quotes | separate collection | admin shows quotes inside bookings |
| reviews | `package`, `date`, no `status` | `packageId`, `createdAt`, `status` |
| inquiries | no `status` | `status` |
| packages | static: `destination`, `duration`, `price`, `itinerary[].title/content` | `location`, `durationDays`, `priceFrom`, `itinerary[].description` |

`orderBy('createdAt')` silently leaves out documents without that field, so seeded packages, reviews and bookings disappear from admin lists.

## Canonical model after the upgrade
No collection is renamed and no existing field is removed. Readers accept both old and new shapes.

- **packages/{package-slug}**: `slug, title, location, durationDays, priceFrom, maxGuests, description, highlights[], inclusions[], exclusions[], itinerary[{day,title,description}], images[], heroImage, isActive, createdAt, updatedAt, updatedBy`; server-owned: `rating, reviewCount`.
- **bookings/{auto}**: `type (booking|quote), reference, packageId, packageTitle, customer{name,email,phone}, guests, travelDates, startDate, endDate, roomType, specialRequests, pricePerPerson, totalPrice, currency, status, userId, createdAt, updatedAt, updatedBy, notifications`. Written only by Cloud Functions.
- **bookingNotes/{bookingId}**: `note, updatedAt, updatedBy`. Staff-only; kept out of `bookings` because customers can read their own booking. Deleted with the booking.
- **reviews/{uid_packageId}**: `userId, name, packageId, rating, comment, status, createdAt`; server-owned: `moderationNote, verifiedBooking`.
- **inquiries/{auto}**: `name, email, phone, subject, message, status, createdAt`. Created only by Cloud Functions.
- **users/{uid}**: `name, email, role, createdAt, lastLogin`. `role` is informational; the custom claim decides access.
- **gallery/{auto}**: `imageUrl, caption, tags[], order, createdAt`.
- **settings/public**: `usdToKes, updatedAt, updatedBy`.
- **auditLogs/{auto}**: `action, target, actorUid, actorEmail, details, createdAt`. Written only by Functions.
- **newsletterSubscribers/{hash}**: `email, source, createdAt`. Written only by Functions.
- **rateLimits, submissionLocks**: internal; no client access; carry `expireAt` for a TTL policy.

## Booking status transitions
`pending → confirmed | cancelled`, `confirmed → completed | cancelled`. `completed` and `cancelled` are final.
