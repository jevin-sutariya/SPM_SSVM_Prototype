"""Centralized BorrowIT configuration for local and hosted execution."""

from dataclasses import dataclass
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def _secret(name, default=""):
    try:
        import streamlit as st
        value = st.secrets.get(name, default)
        if isinstance(value, dict):
            return default
        return value
    except Exception:
        return os.environ.get(name, default)


def _setting(name, default=""):
    return os.environ.get(name, _secret(name, default))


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


def load_settings() -> Settings:
    database_url = _setting("DATABASE_URL", "")
    database_type = _setting("DATABASE_TYPE", "postgres" if database_url.startswith(("postgres://", "postgresql://")) else "sqlite").lower()
    db_path = Path(_setting("BORROWIT_DB_PATH", _setting("SQLITE_PATH", str(ROOT / "data" / "borrowit.db"))))
    if not db_path.is_absolute():
        db_path = ROOT / db_path
    storage_path = Path(_setting("STORAGE_PATH", str(ROOT / "data" / "uploads")))
    if not storage_path.is_absolute():
        storage_path = ROOT / storage_path
    return Settings(
        app_env=_setting("APP_ENV", "local"),
        database_url=database_url,
        database_type=database_type,
        api_base_url=_setting("API_BASE_URL", "http://localhost:8000"),
        app_base_url=_setting("APP_BASE_URL", "http://localhost:8501"),
        port=int(_setting("PORT", _setting("BORROWIT_PORT", "8000"))),
        db_path=db_path,
        storage_path=storage_path,
        smtp_host=_setting("EMAIL_HOST", _setting("SMTP_HOST", "")),
        smtp_port=int(_setting("EMAIL_PORT", _setting("SMTP_PORT", "587"))),
        smtp_username=_setting("EMAIL_USERNAME", _setting("SMTP_USER", "")),
        smtp_password=_setting("EMAIL_PASSWORD", _setting("SMTP_PASSWORD", "")),
        email_from=_setting("EMAIL_FROM", "BorrowIT <no-reply@localhost>"),
        stripe_secret_key=_setting("STRIPE_SECRET_KEY", ""),
        identity_provider=_setting("IDENTITY_PROVIDER", ""),
        identity_provider_api_key=_setting("IDENTITY_PROVIDER_API_KEY", ""),
        notification_scheduler_enabled=_setting("NOTIFICATION_SCHEDULER_ENABLED", "false").lower() in ("1", "true", "yes"),
    )


settings = load_settings()