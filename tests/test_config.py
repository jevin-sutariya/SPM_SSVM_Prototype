import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from config import ConfigurationError, load_settings


class ConfigurationTests(unittest.TestCase):
    def test_local_dotenv_loads_sqlite_settings(self):
        with tempfile.TemporaryDirectory() as directory:
            dotenv = Path(directory) / ".env"
            dotenv.write_text(
                "APP_ENV=local\nDATABASE_TYPE=sqlite\nBORROWIT_DB_PATH=data/local.db\n",
                encoding="utf-8",
            )
            with patch.dict(os.environ, {}, clear=True):
                settings = load_settings(dotenv_path=dotenv, secret_values={})
        self.assertEqual(settings.app_env, "local")
        self.assertEqual(settings.database_type, "sqlite")
        self.assertTrue(str(settings.db_path).endswith("data\\local.db") or str(settings.db_path).endswith("data/local.db"))

    def test_streamlit_secrets_load_hosted_postgres(self):
        with patch.dict(os.environ, {}, clear=True):
            settings = load_settings(secret_values={
                "APP_ENV": "streamlit",
                "DATABASE_TYPE": "postgres",
                "DATABASE_URL": "postgresql://borrowit_user:real-secret@db.provider.example/borrowit?sslmode=require",
            })
        self.assertEqual(settings.database_type, "postgres")
        self.assertIn("db.provider.example", settings.database_url)

    def test_reject_placeholder_postgres_host(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ConfigurationError, "placeholder hostname"):
                load_settings(secret_values={
                    "APP_ENV": "streamlit",
                    "DATABASE_TYPE": "postgres",
                    "DATABASE_URL": "postgresql://user:password@host/database?sslmode=require",
                })

    def test_reject_sqlite_for_streamlit(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ConfigurationError, "requires DATABASE_TYPE=postgres"):
                load_settings(secret_values={"APP_ENV": "streamlit", "DATABASE_TYPE": "sqlite"})

    def test_reject_render_database_type_placeholder(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ConfigurationError, "still a placeholder"):
                load_settings(secret_values={"APP_ENV": "streamlit", "DATABASE_TYPE": "database_type"})


if __name__ == "__main__":
    unittest.main()
