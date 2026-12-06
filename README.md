# BorrowIT

BorrowIT is a campus borrowing and rental marketplace for sharing useful items, managing booking requests, and coordinating pickup and return handovers.

## Run locally

Python 3 is the only required runtime and there are no npm dependencies.

```powershell
python server.py
```

Open [http://localhost:8000/](http://localhost:8000/). The server provides both the
static frontend and the shared BorrowIT API. `BorrowIT.html` redirects to `index.html`.

Streamlit is a hosted integration shell for the existing BorrowIT UI. Deploy
the unchanged HTTP/API service separately and configure its public URL through
`API_BASE_URL`:

```powershell
pip install -r requirements.txt
streamlit run app.py
```

Streamlit does not start the legacy HTTP server or a background scheduler. See
[docs/STREAMLIT_DEPLOYMENT.md](docs/STREAMLIT_DEPLOYMENT.md) for deployment setup.

Demo accounts:

- Owner: `owner@borrowit.demo` / `BorrowIT1`
- Borrower: `borrower@borrowit.demo` / `BorrowIT1`
- Administrator/reviewer: `admin@borrowit.demo` / `BorrowIT1`

## Application architecture

The frontend remains a vanilla JavaScript ES-module application with the existing
BorrowIT visual design. The Python server adds a shared SQLite source of truth,
password-hash-based account authentication, HttpOnly sessions, and provider
boundary endpoints.

Frontend:

- `src/main.js` — routing, initialization, and delegated UI events
- `src/pages/` — page renderers for listings, bookings, pickup, return, disputes, and account screens
- `src/components/` — shared navigation, item cards, status badges, checklists, and notifications
- `src/services/` — API/local persistence fallback, account access, listings, bookings, cost calculations, verification state, and disputes
- `src/data/` — initial campus members and listings
- `src/utils/` — constants, dates, validation, escaping, and image processing
- `src/styles/` — shared design tokens, layout, and component styles

Backend:

- `server.py` — static server, SQLite persistence, sessions, auth, provider configuration boundaries
- `app.py` — Streamlit shell that embeds the existing `index.html` experience
- `database.py` — SQLite/PostgreSQL repository selection
- `config.py` — environment and Streamlit Secrets configuration
- `migrations.py` — repeatable schema migration records and offline operation storage
- `notification_worker.py` — optional external scheduler process
- `data/borrowit.db` — local shared application database (created automatically)

Database and configuration:

- Set `DATABASE_TYPE=postgres` and `DATABASE_URL` for hosted PostgreSQL. Never put credentials in source code.
- Set `BORROWIT_DB_PATH` to change the SQLite file location.
- Set `BORROWIT_PORT` or `PORT` to change the local API listening port (default `8000`). Streamlit Cloud manages its own port.
- Set `STRIPE_SECRET_KEY` to enable a Stripe payment integration boundary. Do not use or log raw card/CVV values.
- Set `IDENTITY_PROVIDER` and `IDENTITY_PROVIDER_API_KEY` for a hosted identity verification provider.
- Set an email/recovery-provider environment configuration before enabling password reset.

For Streamlit Community Cloud, deploy `server.py` as a separate HTTPS API/static
service, then add `APP_ENV = "streamlit"`,
`DATABASE_TYPE = "postgres"`, and the complete provider-issued
`DATABASE_URL` plus `API_BASE_URL` pointing to that service under **App settings → Secrets**. Replace the username,
password, host, and database name with real values; do not paste the example
URL containing `host`. Include `?sslmode=require` when required by the provider.
Hosted mode rejects SQLite and placeholder PostgreSQL credentials instead of
silently switching databases. Local development loads `.env` after process
environment variables and supports either SQLite or a reachable PostgreSQL URL.

For a Render backend, set `APP_ENV=streamlit`, `DATABASE_TYPE=postgres`, and the
real linked PostgreSQL `DATABASE_URL` in the Render service environment. Render
provides `PORT`; do not set `DATABASE_TYPE=database_type`. Rotate any database
password that was previously placed in a committed example file.

## External provider setup

The application does not claim that payment, identity, payout, refund, deposit,
or password-recovery operations succeeded when no provider confirms them.

- **Payments/bank accounts:** provider credentials are currently unavailable.
  The API exposes only provider configuration and hosted-tokenization boundaries.
  Raw card numbers, CVVs, and bank credentials must never be sent to this server.
- **Identity verification:** provider credentials are unavailable. The UI does not
  collect identity documents or selfies.
- **Password reset:** no email/recovery provider is configured.
- **Deployment/HTTPS:** run behind a reverse proxy for production HTTPS before
  exposing sessions outside localhost.

## Demo data and responsive UI

The server startup migration adds deterministic demo users and listings when
they are missing. Demo accounts use `BorrowIT1`. An administrator can call
`POST /api/admin/seed` after login to add repeatable demo messages and
notifications.

The redesigned header includes a profile avatar, notification dropdown,
mobile navigation, notification counts, and logout. Browse supports optional
date, location, price, condition, category, mode, and sorting controls.

New registrations enter mandatory email and identity onboarding. Identity
submissions remain Pending Review until an authorized reviewer acts. A
submitted selfie becomes the default profile picture. Draft identity metadata
can be resumed from the server.

The payment page uses full-card-entry prototype fields but tokenizes them
server-side into masked, simulated card records. Raw card numbers and CVV
values are not persisted or returned. Profile navigation supports direct
section hashes such as `#/profile/profile-payments`.

Payment summaries use a shared breakdown: rental fee, configured 10% service
fee on positive rental fees, refundable security deposit, applicable late fee,
checkout total, and owner payout. Deposits are not owner income. Real provider
states remain unavailable in the demo; pending charges, deposits, refunds, and
settlements are identified as such rather than as completed money movement.

Identity submissions enter Pending Review and are automatically changed to the
demo-verified state after 60 seconds. This is a controlled manual/demo review
simulation, not government or biometric verification. Account deletion requests
use a 30-day server retention period and remain blocked by outstanding
obligations.

## Testing

Open:

```text
http://localhost:8000/tests/browser-test-runner.html
```

The test page executes the BorrowIT service and regression suite in a real
browser. The summary must read with zero failed tests.

Backend smoke checks:

```powershell
curl.exe -sS http://localhost:8000/api/health
Invoke-RestMethod -Uri http://localhost:8000/api/auth/login -Method Post -ContentType "application/json" -Body '{"email":"borrower@borrowit.demo","password":"BorrowIT1"}'
```
Server endpoint tests:

```powershell
python -m unittest tests/test_server.py
```

Database migrations and backups:

- `server.py` creates `app_state`, `sessions`, and feature tables automatically.
- Back up the configured SQLite file plus uploaded evidence storage as a consistent pair.
- The application uses SQLite WAL mode. Stop the server before copying a backup, or use SQLite online-backup tooling.
- Retained transaction/dispute/audit records are scheduled separately from profile deletion.

## Current limitations

- Browser local storage remains a compatibility mirror; the server API and configured database are the shared source of truth.
- Pickup and return operations are queued in IndexedDB and marked synchronized only after server validation. Failed operations remain queued for retry.
- Checklist evidence is resized locally and sent with queued operations. Production deployments should configure private object storage.
- Real payments, bank payouts, identity review, and email recovery need external
  provider credentials and hosted/provider-specific implementation.

## Payment breakdown rules

- Rental fee: configured daily rental price × billable rental days.
- Platform service fee: 10% of a positive rental fee, with a minimum $1 where configured.
- Security deposit: listing deposit, excluded from rental income and owner payout.
- Late fee: existing 1.5× daily-rate policy when overdue.
- Checkout total: rental fee + service fee + security deposit.
- Owner payout: final rental fee - final service fee + applicable late fee.
- Deposit/refund/settlement labels remain pending until a provider or confirmed workflow completes them.
