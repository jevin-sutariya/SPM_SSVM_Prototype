# BorrowIT deployment

## Architecture

- `app.py` is a Streamlit integration shell for the existing BorrowIT frontend. It does not duplicate login, booking, payment, or handover UI.
- `server.py` remains the local HTTP/API service for the existing vanilla JavaScript client.
- `database.py` selects the configured SQLite or PostgreSQL repository. The legacy JSON state document remains compatible while the migration table and idempotency records are stored server-side.
- `src/services/offlineSyncService.js` stores handover operations in IndexedDB with a localStorage mirror and sends them to `/api/offline-sync` when connectivity returns.
- `notification_worker.py` is an external scheduler process. Streamlit reruns never start it.

The server/API is authoritative. A locally queued handover is provisional until the server validates and acknowledges it.

## Local development

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
streamlit run app.py
```

For the existing browser client, run the API/static server separately:

```powershell
python server.py
```

Then open `http://localhost:8000/`. Do not run both processes on the same port.

To run notifications locally in a separate process:

```powershell
$env:NOTIFICATION_SCHEDULER_ENABLED="true"
python notification_worker.py
```

Use `DATABASE_TYPE=sqlite` and `BORROWIT_DB_PATH=data/borrowit.db` for local persistence. Existing SQLite records are retained. The migration `offline-operations-v1` adds the idempotency table without replacing application state.

## Render backend configuration

For a Render service running `python server.py`, set these service environment variables:

```text
APP_ENV=streamlit
DATABASE_TYPE=postgres
DATABASE_URL=<the complete connection string from the linked Render PostgreSQL database>
NOTIFICATION_SCHEDULER_ENABLED=false
```

Render supplies `PORT`; do not set `DATABASE_TYPE=database_type` or copy the
placeholder values from an example URL. The backend rejects those values before
opening a connection. If a real password was ever committed to `.env.example`,
rotate it in the PostgreSQL provider and update the Render environment variable.

## Streamlit Community Cloud

1. Deploy the existing `server.py` application as an independent HTTPS service. It serves `index.html`, `src/`, and `/api/*`.
2. Set the Streamlit entry point to `app.py`.
3. Add secrets in the app settings. Do not commit `.streamlit/secrets.toml`.
4. Set `API_BASE_URL` to the public URL of that existing BorrowIT server. Do not use `localhost`.
5. Use a hosted PostgreSQL database for that backend; the Streamlit filesystem is not durable production storage.
6. Do not set `PORT` or `BORROWIT_PORT` for Streamlit Cloud.
7. Run notifications from an external scheduler or worker service. Do not enable the in-process scheduler in Streamlit.

Example Streamlit secrets:

```toml
APP_ENV = "streamlit"
DATABASE_TYPE = "postgres"
# Paste the complete connection string from your hosted PostgreSQL provider.
# Do not leave placeholder values such as host, user, password, or database.
DATABASE_URL = "postgresql://REAL_USER:REAL_PASSWORD@REAL_PROVIDER_HOST/REAL_DATABASE?sslmode=require"
API_BASE_URL = "https://borrowit-api.example.com"
APP_BASE_URL = "https://spmssvmprototype-h7h2rzwupwbycvuhnl9qm5.streamlit.app/"
STORAGE_PATH = "data/uploads"
NOTIFICATION_SCHEDULER_ENABLED = "false"
STRIPE_SECRET_KEY = ""
IDENTITY_PROVIDER = ""
IDENTITY_PROVIDER_API_KEY = ""
EMAIL_HOST = ""
EMAIL_PORT = "587"
EMAIL_USERNAME = ""
EMAIL_PASSWORD = ""
EMAIL_FROM = "iamjevinsutariya08@gmail.com"
```

The Streamlit shell loads the existing application from `API_BASE_URL/index.html`.
The browser therefore uses the existing routes, CSS, JavaScript services, local
offline storage, and API authorization. The application reads process environment variables first, then Streamlit Secrets,
then a local `.env` file. Streamlit Secrets should contain the real connection
string, not the example above. The loader rejects placeholder hosts and refuses
to initialize hosted deployments with SQLite. Credentials are never hardcoded.
Payment, identity, email, and private evidence storage still require a real
provider configuration before production use.

## Offline handover synchronization

The browser creates a unique operation ID for each code exchange or checklist action and stores it in IndexedDB. A localStorage mirror supports browsers without IndexedDB. Reconnection posts pending operations to `/api/offline-sync`; the server checks session authorization, booking status, phase, code, checklist values, and duplicate operation IDs in a database transaction boundary. Successful operations are marked synchronized. Failed operations remain queued with an error and retry count.

The current browser flow queues resized evidence data for supported checklist actions. It does not queue identity documents or payment credentials. Conflicting or stale operations are rejected by the server and are not silently merged.

## Database and migrations

`config.py` loads `APP_ENV`, `DATABASE_TYPE`, `DATABASE_URL`, storage, email, provider, and port settings. `migrations.py` records schema changes. SQLite is retained for local development; PostgreSQL uses `psycopg` in `database.py`. Back up SQLite with SQLite online-backup tooling, and use hosted PostgreSQL backups for Streamlit deployment.

## Validation

```powershell
python -m py_compile server.py app.py config.py database.py migrations.py notification_worker.py
python -m unittest -v tests/test_server.py
python server.py
streamlit run app.py
```

A browser is required for the existing browser regression page at `http://localhost:8000/tests/browser-test-runner.html`. Streamlit Cloud startup additionally requires a reachable PostgreSQL URL and secrets configured in the deployment settings.
