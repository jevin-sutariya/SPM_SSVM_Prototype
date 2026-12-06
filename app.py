"""BorrowIT Streamlit entry point.

This module is the Streamlit client. It reads and mutates data through the
same repository used by the API, and deliberately does not start an HTTP
server, scheduler, or background worker during Streamlit reruns.
"""

import streamlit as st

from config import settings
from server import DB, verify_password


st.set_page_config(page_title="BorrowIT", page_icon="📦", layout="wide")


def current_user():
    user_id = st.session_state.get("user_id")
    state = DB.load()
    return state, next((user for user in state.get("users", []) if user.get("id") == user_id), None)


def login():
    st.title("BorrowIT")
    st.caption("Campus borrowing and rental community")
    with st.form("login"):
        email = st.text_input("Email")
        password = st.text_input("Password", type="password")
        submitted = st.form_submit_button("Sign in")
    if submitted:
        state = DB.load()
        user = next((row for row in state.get("users", []) if row.get("email", "").lower() == email.strip().lower()), None)
        if not user or not verify_password(password, user.get("salt", ""), user.get("hash", "")):
            st.error("Email or password is incorrect.")
        else:
            st.session_state.user_id = user["id"]
            st.rerun()
    st.info("Use the configured API/browser client for the full handover workflow. Streamlit uses the same server-side database.")


def render_browse(state):
    st.header("Browse items")
    query = st.text_input("Search listings", key="listing_query").strip().lower()
    listings = [row for row in state.get("listings", []) if row.get("status") == "active"]
    if query:
        listings = [row for row in listings if query in f"{row.get('name', '')} {row.get('description', '')} {row.get('category', '')}".lower()]
    if not listings:
        st.info("No active listings match your search.")
        return
    for listing in listings:
        with st.container(border=True):
            st.subheader(listing.get("name", "Untitled listing"))
            st.write(listing.get("description", ""))
            st.caption(f"{listing.get('category', 'Other')} · Pickup: {listing.get('pickup', 'By arrangement')} · Owner: {listing.get('ownerId', '')}")
            st.write(f"Rental: ${float(listing.get('price') or 0):.2f}/day · Deposit: ${float(listing.get('deposit') or 0):.2f}")


def render_bookings(state, user):
    st.header("My bookings")
    rows = [row for row in state.get("bookings", []) if user["id"] in (row.get("borrowerId"), row.get("ownerId"))]
    if not rows:
        st.info("No bookings yet.")
        return
    for booking in rows:
        listing = next((row for row in state.get("listings", []) if row.get("id") == booking.get("listingId")), booking.get("listingSnapshot", {}))
        st.write(f"**{listing.get('name', 'Item')}** · {booking.get('pickupDate')} to {booking.get('returnDate')} · **{booking.get('status')}**")


def render_requests(state, user):
    st.header("Incoming requests")
    owned = {row.get("id") for row in state.get("listings", []) if row.get("ownerId") == user["id"]}
    rows = [row for row in state.get("requests", []) if row.get("listingId") in owned]
    if not rows:
        st.info("No incoming requests.")
        return
    for request in rows:
        listing = next((row for row in state.get("listings", []) if row.get("id") == request.get("listingId")), {})
        st.write(f"**{listing.get('name', 'Item')}** · {request.get('pickupDate')} to {request.get('returnDate')} · **{request.get('status')}**")


def render_messages(state, user):
    st.header("Messages")
    rows = [row for row in state.get("messages", []) if user["id"] in (row.get("senderId"), row.get("recipientId"))]
    if not rows:
        st.info("No messages yet.")
        return
    for message in sorted(rows, key=lambda row: row.get("createdAt", ""), reverse=True):
        listing = next((row for row in state.get("listings", []) if row.get("id") == message.get("listingId")), {})
        st.write(f"**{listing.get('name', 'Listing')}** · {message.get('body', '')}")


def render_admin(state, user):
    st.header("Review workspace")
    if user.get("role") not in ("admin", "support"):
        st.warning("This workspace is restricted to authorized reviewers.")
        return
    pending = [row for row in state.get("identitySubmissions", []) if row.get("status") == "Pending Review"]
    disputes = [row for row in state.get("disputes", []) if row.get("status") != "Resolved"]
    st.metric("Pending identity reviews", len(pending))
    st.metric("Open disputes", len(disputes))
    if pending:
        st.dataframe([{key: row.get(key, "") for key in ("id", "userId", "status", "submittedAt")} for row in pending], use_container_width=True)
    if disputes:
        st.dataframe([{key: row.get(key, "") for key in ("id", "bookingId", "category", "status")} for row in disputes], use_container_width=True)


def main():
    state, user = current_user()
    if not user:
        login()
        return
    with st.sidebar:
        st.write(f"Signed in as **{user.get('name', 'Member')}**")
        if st.button("Sign out"):
            st.session_state.pop("user_id", None)
            st.rerun()
        page = st.radio("Workspace", ["Browse", "My bookings", "Messages", "Incoming requests", "Review workspace"])
        st.caption(f"Environment: {settings.app_env} · Database: {settings.database_type}")
    if page == "Browse":
        render_browse(state)
    elif page == "My bookings":
        render_bookings(state, user)
    elif page == "Messages":
        render_messages(state, user)
    elif page == "Incoming requests":
        render_requests(state, user)
    else:
        render_admin(state, user)


if __name__ == "__main__":
    main()
else:
    main()
