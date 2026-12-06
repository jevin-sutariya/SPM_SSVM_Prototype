"""Database factory and PostgreSQL adapter.

The legacy browser client still uses the compatible JSON state repository. Both
backends expose the same small repository contract so the Streamlit entry point
does not open a second server or maintain a second source of truth.
"""

import json
import threading

from migrations import apply_postgres_migrations


class PostgresDatabase:
    def __init__(self, url):
        if not url:
            raise RuntimeError("DATABASE_URL is required when DATABASE_TYPE=postgres.")
        try:
            import psycopg
            from psycopg.rows import dict_row
        except ImportError as error:
            raise RuntimeError("Install requirements.txt to use PostgreSQL.") from error
        from server import normalize_payment_records, now_iso, seed_state

        self._psycopg = psycopg
        self._dict_row = dict_row
        self._normalize_payment_records = normalize_payment_records
        self._now_iso = now_iso
        self._seed_state = seed_state
        try:
            self.conn = psycopg.connect(url, row_factory=dict_row)
        except psycopg.OperationalError as error:
            raise RuntimeError(
                "Could not connect to PostgreSQL. Check DATABASE_URL in local .env or "
                "Streamlit Secrets: use the real provider hostname, database name, "
                "username, password, and sslmode=require. The configured database was "
                "not replaced with SQLite."
            ) from error
        self.lock = threading.RLock()
        with self.conn.cursor() as cursor:
            cursor.execute("""CREATE TABLE IF NOT EXISTS app_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )""")
            cursor.execute("""CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT,
                created_at TEXT NOT NULL
            )""")
        apply_postgres_migrations(self.conn)
        self.conn.commit()
        if not self._has_state():
            self.save(seed_state())

    def _has_state(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT 1 FROM app_state WHERE id = 1")
            return cursor.fetchone() is not None

    def load(self):
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT state_json FROM app_state WHERE id = 1")
            row = cursor.fetchone()
        return json.loads(row["state_json"]) if row else self._seed_state()

    def save(self, state):
        with self.lock:
            self._normalize_payment_records(state)
            with self.conn.cursor() as cursor:
                cursor.execute("""INSERT INTO app_state (id, state_json, updated_at) VALUES (1, %s, %s)
                    ON CONFLICT (id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = EXCLUDED.updated_at""",
                    (json.dumps(state, ensure_ascii=False), self._now_iso()))
            self.conn.commit()

    def update_state(self, callback):
        with self.lock:
            state = self.load()
            result = callback(state)
            self.save(state)
            return result

    def create_session(self, user_id):
        import secrets
        token = secrets.token_urlsafe(32)
        with self.conn.cursor() as cursor:
            cursor.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (%s, %s, %s)",
                           (token, user_id, self._now_iso()))
        self.conn.commit()
        return token

    def session_user_id(self, token):
        if not token:
            return None
        with self.conn.cursor() as cursor:
            cursor.execute("SELECT user_id FROM sessions WHERE token = %s", (token,))
            row = cursor.fetchone()
        return row["user_id"] if row else None

    def delete_session(self, token):
        if token:
            with self.conn.cursor() as cursor:
                cursor.execute("DELETE FROM sessions WHERE token = %s", (token,))
            self.conn.commit()


def create_database(path, database_url="", database_type="sqlite"):
    if database_type == "postgres" or database_url.startswith(("postgres://", "postgresql://")):
        return PostgresDatabase(database_url)
    from server import Database
    return Database(path)