# BorrowIT Testing Report

## Automated results

- Browser service suite: 45 passed, 0 failed after cache refresh.
- Backend unittest suite: 6 passed, 0 failed.
- Python syntax check: passed.
- API health check: passed.
- Demo login: passed.
- Sensitive state response: password hash/salt fields excluded.
- Demo card endpoint: passed with re-authentication and masked metadata.
- Mock identity endpoint: passed with mock/test marker and private submission fields.

## Responsive verification

- 390 × 844: no horizontal overflow; compact header, avatar, notification bell, and navigation toggle rendered.
- 1366 × 768: no horizontal overflow; desktop navigation, avatar, notification bell, and logout rendered.
- Messages: mobile conversation-list and composer layout rendered without horizontal overflow.
- Profile: mobile profile section navigation and no notifications section rendered.

## Defect verification

- Browse with no date filters: fixed by removing missing-distance-as-999 and no-date restrictions.
- Optional date range: pickup/return overlap logic implemented.
- Both borrow/rent listings: browse and request logic supports both.
- Header cache: service-worker cache bumped; stale Profile/header caches were unregistered during verification.
- Mobile logout/menu: logout was moved to the mobile menu and the desktop logout remains in the desktop header.
- Notifications: header dropdown and mark-read actions implemented.
- Payment breakdown: centralized rental, fee, deposit, late-fee, payout, and total calculations verified across browser tests.

## Remaining unverified/external items

- Physical Android/iPhone device matrices were not available.
- Real identity-provider document review and biometric matching require credentials.
- Real card, bank, deposit, payout, refund, and settlement operations require a payment provider.
- SMTP delivery requires credentials. Development email capture is the local fallback.
- Server-side evidence storage encryption, online file synchronization, and production backup automation remain external/configuration work.
- The notification sprite is now injected once in `index.html`, reused by `<use href="#svgrepo-133673">`, and verified in-browser at 22 × 22 pixels with a 40 × 40 interactive button. The exact external SVG path payload was not included in the supplied text or repository, so the visible bell shape is a local bell implementation; no text or emoji is used.
