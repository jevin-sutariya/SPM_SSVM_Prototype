"""Small, repeatable schema migrations shared by BorrowIT database backends."""

from datetime import datetime, timezone


SCHEMA_VERSION = 3


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def apply_sqlite_migrations(connection):
    connection.execute("""CREATE TABLE IF NOT EXISTS migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
    )""")
    connection.execute("""CREATE TABLE IF NOT EXISTS offline_operations (
        operation_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        booking_id TEXT NOT NULL,
        phase TEXT NOT NULL,
        result_json TEXT NOT NULL,
        created_at TEXT NOT NULL
    )""")
    connection.execute(
        "INSERT OR IGNORE INTO migrations (name, applied_at) VALUES (?, ?)",
        ("offline-operations-v1", now_iso()),
    )


def apply_postgres_migrations(connection):
    with connection.cursor() as cursor:
        cursor.execute("""CREATE TABLE IF NOT EXISTS migrations (
            name TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL
        )""")
        cursor.execute("""CREATE TABLE IF NOT EXISTS offline_operations (
            operation_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            booking_id TEXT NOT NULL,
            phase TEXT NOT NULL,
            result_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )""")
        cursor.execute(
            "INSERT INTO migrations (name, applied_at) VALUES (%s, %s) ON CONFLICT (name) DO NOTHING",
            ("offline-operations-v1", now_iso()),
        )


def migration_status(connection, postgres=False):
    query = "SELECT name, applied_at FROM migrations ORDER BY applied_at"
    if postgres:
        with connection.cursor() as cursor:
            cursor.execute(query)
            return cursor.fetchall()
    return connection.execute(query).fetchall()