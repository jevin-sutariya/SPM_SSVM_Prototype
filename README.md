# BorrowIT

BorrowIT is a campus borrowing and rental marketplace for sharing useful items, managing booking requests, and coordinating pickup and return handovers.

## Run locally

Python is the only required tool. From the project root, run:

```powershell
python -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/) in a browser. ES modules and browser password hashing require serving the app over localhost; do not open `index.html` directly with `file://`.

There are no npm dependencies to install. `BorrowIT.html` redirects to `index.html`.

## Application structure

- `src/main.js` — routing, initialization, and delegated UI events
- `src/pages/` — page renderers for listings, bookings, pickup, return, disputes, and account screens
- `src/components/` — shared navigation, item cards, status badges, checklists, and notifications
- `src/services/` — browser persistence, account access, listings, bookings, cost calculations, verification state, and disputes
- `src/data/` — initial campus members and listings
- `src/utils/` — constants, dates, validation, escaping, and image processing
- `src/styles/` — shared design tokens, layout, and component styles

## Current service availability

BorrowIT currently runs entirely in the browser. App data is stored in browser storage and is not shared across devices or sent to a server. Password hashes are also stored in browser storage; this is not a production authentication system.

Identity verification is not connected to a verification provider. The identity page explains the intended ID and selfie requirements but does not collect or transmit documents. Verification status is not confirmed by an external service.

Booking costs, service fees, deposits, late fees, and settlement amounts are estimates. BorrowIT does not process payments, deposit authorizations, owner payouts, or refunds. Dispute decisions are recorded locally and do not move funds.

Checklist photos are resized and stored in browser storage. Offline checklist changes remain on the device; they are not synchronized to a server.
