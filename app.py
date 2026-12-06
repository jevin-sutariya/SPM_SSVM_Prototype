"""Streamlit launcher for the existing BorrowIT web application.

The local BorrowIT frontend remains the source implementation. Streamlit hosts
an integration shell around the same HTML, CSS, JavaScript routes, and backend
origin; it does not duplicate application workflows or start another server.
"""

import html
from urllib.parse import urlparse

import streamlit as st

from config import settings


st.set_page_config(page_title="BorrowIT", page_icon="📦", layout="wide", initial_sidebar_state="collapsed")


def backend_origin():
    origin = settings.api_base_url.strip().rstrip("/")
    if not origin:
        raise RuntimeError(
            "API_BASE_URL is required for Streamlit deployment. Set it to the public URL "
            "of the BorrowIT server that serves index.html and /api/*; do not use localhost "
            "on Streamlit Community Cloud."
        )
    parsed = urlparse(origin)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise RuntimeError(
            "API_BASE_URL must be an absolute http(s) URL for the existing BorrowIT server, "
            "for example https://borrowit-api.example.com."
        )
    if settings.app_env.lower() in ("streamlit", "production", "prod", "cloud") and parsed.hostname in (
        "localhost", "127.0.0.1", "::1"
    ):
        raise RuntimeError(
            "Streamlit Cloud cannot reach a local API_BASE_URL. Deploy the existing "
            "BorrowIT server separately and set its public HTTPS URL in Streamlit Secrets."
        )
    return origin


def main():
    try:
        origin = backend_origin()
    except RuntimeError as error:
        st.error("BorrowIT deployment configuration is incomplete.")
        st.code(str(error))
        st.markdown("Configure `API_BASE_URL` in Streamlit Secrets, then reload the app.")
        return

    st.markdown(
        """
        <style>
        [data-testid="stHeader"], [data-testid="stToolbar"] { display: none; }
        html, body, [data-testid="stApp"], [data-testid="stAppViewContainer"],
        [data-testid="stMain"], [data-testid="stMainBlockContainer"] {
            overflow: hidden !important;
        }
        [data-testid="stAppViewContainer"],
        [data-testid="stAppViewContainer"] > .main,
        [data-testid="stMainBlockContainer"],
        [data-testid="stElementContainer"],
        [data-testid="stMarkdown"],
        [data-testid="stMarkdownContainer"] {
            width: 100%;
            max-width: none;
            min-width: 0;
            padding: 0 !important;
            margin: 0 !important;
        }
        .borrowit-frame {
            position: fixed;
            inset: 0;
            display: block;
            width: 100vw !important;
            height: 100vh;
            height: 100dvh;
            min-height: 0;
            border: 0;
            margin: 0;
            padding: 0;
            overflow: auto;
            z-index: 1;
        }
        </style>
        """,
        unsafe_allow_html=True,
    )
    st.markdown(
        f'<iframe class="borrowit-frame" title="BorrowIT" src="{html.escape(origin, quote=True)}/index.html" allow="camera; microphone" loading="eager"></iframe>',
        unsafe_allow_html=True,
    )


if __name__ == "__main__":
    main()
