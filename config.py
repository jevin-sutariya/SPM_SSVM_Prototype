"""Centralized BorrowIT configuration for local and hosted execution."""

from dataclasses import dataclass
import os
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
PLACEHOLDER_VALUES = {
    "host", "hostname", "your-host", "your_host", "example.com",
    "user", "username", "password", "database", "db", "dbname",
}


class ConfigurationError(RuntimeError):
    """Raised when deployment configuration cannot safely initialize the app."""


def _read_dotenv(path):
    values = {}
    if not path or not path.is_file():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        values[name] = value
    return values


def _streamlit_secrets():
    try:
        import streamlit as st
        return {key: value for key, value in st.secrets.items() if not isinstance(value, dict)}
    except Exception:
        return {}


def _setting(name, default="", dotenv=None, secrets=None):
    if name in os.environ:
        return os.environ[name]
    if secrets and name in secrets:
        return str(secrets[name])
    if dotenv and name in dotenv:
        return dotenv[name]
    return default


def _validate_database(database_type, database_url, app_env):
    if database_type in ("database_type", "your_database_type", "<database_type>"):
        raise ConfigurationError(
            "DATABASE_TYPE is still a placeholder. Set it to 'postgres' for the Render "
            "backend or 'sqlite' for local development."
        )
    if database_type not in ("sqlite", "postgres"):
        raise ConfigurationError(
            f"Unsupported DATABASE_TYPE={database_type!r}. Use 'sqlite' or 'postgres'."
        )
    hosted = app_env.lower() in ("streamlit", "production", "prod", "cloud")
    if hosted and database_type != "postgres":
        raise ConfigurationError(
            "Hosted deployment requires DATABASE_TYPE=postgres and a hosted DATABASE_URL; "
            "SQLite is not durable on Streamlit Community Cloud."
        )
    if database_type == "sqlite":
        return
    if not database_url:
        raise ConfigurationError(
            "DATABASE_URL is required for PostgreSQL. Add the complete connection string "
            "to local .env or Streamlit Secrets."
        )
    parsed = urlsplit(database_url)
    if parsed.scheme not in ("postgres", "postgresql") or not parsed.hostname:
        raise ConfigurationError(
            "DATABASE_URL must be a PostgreSQL URL such as "
            "postgresql://USER:PASSWORD@REAL_HOST/DATABASE?sslmode=require."
        )
    host = parsed.hostname.lower()
    database = parsed.path.lstrip("/").lower()
    username = (parsed.username or "").lower()
    password = parsed.password or ""
    if host in PLACEHOLDER_VALUES or host.startswith(("your-", "your_", "<")):
        raise ConfigurationError(
            "DATABASE_URL still contains a placeholder hostname. Replace 'host' with the "
            "actual hostname from your PostgreSQL provider."
        )
    if username in PLACEHOLDER_VALUES or username.startswith(("your-", "your_", "<")):
        raise ConfigurationError("DATABASE_URL contains a placeholder database username.")
    if database in PLACEHOLDER_VALUES or database.startswith(("your-", "your_", "<")):
        raise ConfigurationError("DATABASE_URL contains a placeholder database name.")
    if hosted and host in ("localhost", "127.0.0.1", "::1"):
        raise ConfigurationError(
            "Streamlit Cloud cannot reach a local PostgreSQL host. Use the public/hosted "
            "PostgreSQL connection string from your provider."
        )
    if hosted and (not password or password.lower() in PLACEHOLDER_VALUES):
        raise ConfigurationError(
            "DATABASE_URL must contain the real PostgreSQL password in Streamlit Secrets."
        )


@dataclass(frozen=True)
class Settings:
    app_env: str
    database_url: str
    database_type: str
    api_base_url: str
    app_base_url: str
    port: int
    db_path: Path
    storage_path: Path
    smtp_host: str
    smtp_port: int
    smtp_username: str
    smtp_password: str
    email_from: str
    stripe_secret_key: str
    identity_provider: str
    identity_provider_api_key: str
    notification_scheduler_enabled: bool


def load_settings(dotenv_path=None, secret_values=None) -> Settings:
    dotenv = _read_dotenv(Path(dotenv_path) if dotenv_path else ROOT / ".env")
    secrets = _streamlit_secrets() if secret_values is None else secret_values
    app_env = _setting("APP_ENV", "local", dotenv, secrets)
    database_url = _setting("DATABASE_URL", "", dotenv, secrets).strip()
    configured_type = _setting("DATABASE_TYPE", "", dotenv, secrets).strip().lower()
    database_type = configured_type or ("postgres" if database_url.startswith(("postgres://", "postgresql://")) else "sqlite")
    _validate_database(database_type, database_url, app_env)
    db_path = Path(_setting("BORROWIT_DB_PATH", _setting("SQLITE_PATH", str(ROOT / "data" / "borrowit.db"), dotenv, secrets), dotenv, secrets))
    if not db_path.is_absolute():
        db_path = ROOT / db_path
    storage_path = Path(_setting("STORAGE_PATH", str(ROOT / "data" / "uploads"), dotenv, secrets))
    if not storage_path.is_absolute():
        storage_path = ROOT / storage_path
    return Settings(
        app_env=app_env,
        database_url=database_url,
        database_type=database_type,
        api_base_url=_setting("API_BASE_URL", "http://localhost:8000", dotenv, secrets),
        app_base_url=_setting("APP_BASE_URL", "http://localhost:8501", dotenv, secrets),
        port=int(_setting("PORT", _setting("BORROWIT_PORT", "8000", dotenv, secrets), dotenv, secrets)),
        db_path=db_path,
        storage_path=storage_path,
        smtp_host=_setting("EMAIL_HOST", _setting("SMTP_HOST", "", dotenv, secrets), dotenv, secrets),
        smtp_port=int(_setting("EMAIL_PORT", _setting("SMTP_PORT", "587", dotenv, secrets), dotenv, secrets)),
        smtp_username=_setting("EMAIL_USERNAME", _setting("SMTP_USER", "", dotenv, secrets), dotenv, secrets),
        smtp_password=_setting("EMAIL_PASSWORD", _setting("SMTP_PASSWORD", "", dotenv, secrets), dotenv, secrets),
        email_from=_setting("EMAIL_FROM", "BorrowIT <no-reply@localhost>", dotenv, secrets),
        stripe_secret_key=_setting("STRIPE_SECRET_KEY", "", dotenv, secrets),
        identity_provider=_setting("IDENTITY_PROVIDER", "", dotenv, secrets),
        identity_provider_api_key=_setting("IDENTITY_PROVIDER_API_KEY", "", dotenv, secrets),
        notification_scheduler_enabled=_setting("NOTIFICATION_SCHEDULER_ENABLED", "false", dotenv, secrets).lower() in ("1", "true", "yes"),
    )


settings = load_settings()