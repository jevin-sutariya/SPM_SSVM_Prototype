# BorrowIT v1.1 prototype

BorrowIT is a no-build vanilla JavaScript application using ES modules, HTML, and CSS. The app preserves the original BorrowIT colors and campus-sharing workflows while separating pages, components, services, data, and styles.

## Run locally

Python 3 is the only required tool. From the project root, run:

```powershell
python -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/) in a browser. ES modules and browser password hashing require serving the app over localhost; do not open `index.html` directly with `file://`.

There are no npm dependencies to install. `BorrowIT.html` remains as a compatibility redirect to `index.html`.

## Demo accounts

| Account | Email | Initial password |
| --- | --- | --- |
| Jevin Sutariya | `owner@borrowit.demo` | `BorrowIT1` |
| Manush Khatri | `manush@borrowit.demo` | `BorrowIT1` |
| Shubo Debnath | `borrower@borrowit.demo` | `BorrowIT1` |

Registered and migrated passwords are saved only as PBKDF2 hashes with salts. After a password reset, sign in with the new password you chose; the app does not reveal or store it in plaintext.

## Structure

- `src/main.js` — router, app initialization, delegated UI events
- `src/pages/` — individual page renderers
- `src/components/` — shared navigation, item cards, status badges, checklists, and toast
- `src/services/` — persistence, authentication, listings, bookings, simulated payments, verification, and disputes
- `src/data/demoData.js` — sample campus users and listings
- `src/utils/` — constants, dates, validation, escaping, and image processing
- `src/styles/` — shared variables, layout, and component styles
- `Photos/Calculator0.png` — existing calculator listing image

## Prototype limitations

- Data is browser-local and shared only by tabs in the same browser profile and origin. Incognito windows and separate browsers have isolated storage.
- Authentication, identity checks, payment, deposits, disputes, and receipts are simulations. The prototype is not a production authentication or payment system.
- LocalStorage is not a secure data store. Do not enter real credentials, payment information, or identity documents.
- Checklist images are resized and stored in LocalStorage; browser storage limits apply.
- Checklist confirmations are queued in browser LocalStorage while offline and marked synchronized when connectivity returns. The service worker caches the app shell for offline reopening after an initial online visit.
- Use the "Simulate offline mode" button in Profile to test offline checklist behavior without disabling the browser network. Use "Go back online (prototype)" to synchronize queued changes. The online state does not show a persistent status banner.
- After both pickup checklists are confirmed, the prototype marks the rental as charged and places a simulated deposit hold. No real card charge or hold occurs.
- Late return fee is simulated at 1.5 times the daily rental price per started 24-hour period after the stated return deadline. Early return settlement charges at least one 24-hour rental day and refunds unused full rental days after both checklists are confirmed.
- Listing deposits are allowed in both Free Lending and For Rent modes. Items declared above $5 require a positive refundable deposit. New listings default to 70% of declared item value above that threshold.
