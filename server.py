import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import sys
import threading
from datetime import datetime, timedelta, timezone
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
from config import settings
from database import create_database
from migrations import apply_sqlite_migrations

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DB_PATH = settings.db_path
PORT = settings.port
SESSION_COOKIE = "borrowit_session"


def now_iso():
    return datetime.now(timezone.utc).isoformat()

def round_money(amount):
    return round(max(0.0, float(amount or 0)), 2)

def normalize_payment_records(state):
    listings = {listing["id"]: listing for listing in state.get("listings", [])}
    bookings = {booking["id"]: booking for booking in state.get("bookings", [])}
    for transaction in state.get("transactions", []):
        booking = bookings.get(transaction.get("bookingId"))
        if not booking:
            continue
        listing = listings.get(booking.get("listingId")) or booking.get("listingSnapshot") or {}
        try:
            pickup = datetime.strptime(str(booking["pickupDate"]), "%Y-%m-%d")
            returned = datetime.strptime(str(booking["returnDate"]), "%Y-%m-%d")
            days = max(1, (returned - pickup).days)
        except (KeyError, TypeError, ValueError):
            days = max(1, int(booking.get("days") or 1))
        daily_price = round_money(listing.get("price") or 0)
        mode = str(booking.get("mode") or listing.get("mode") or "").lower()
        rental_fee = round_money(daily_price * days) if "rent" in mode or "both" in mode else 0.0
        service_fee = round_money(rental_fee * 0.10) if rental_fee > 0 else 0.0
        if service_fee > 0:
            service_fee = max(1.0, service_fee)
        deposit = round_money(listing.get("deposit") or booking.get("depositAmount") or 0)
        booking["days"] = days
        booking["rentalFee"] = rental_fee
        booking["serviceFee"] = service_fee
        booking["depositAmount"] = deposit
        late_fee = round_money(transaction.get("lateFee") or 0)
        final_rental = round_money(transaction.get("finalRentalFee") if transaction.get("finalRentalFee") is not None else rental_fee)
        final_service = round_money(transaction.get("finalServiceFee") if transaction.get("finalServiceFee") is not None else service_fee)
        transaction["rentalFee"] = rental_fee
        transaction["serviceFee"] = service_fee
        transaction["depositAmount"] = deposit
        transaction["finalRentalFee"] = final_rental
        transaction["finalServiceFee"] = final_service
        transaction["lateFee"] = late_fee
        transaction["ownerPayoutAmount"] = round_money(final_rental - final_service + late_fee)
        transaction["checkoutTotal"] = round_money(rental_fee + service_fee + deposit)
        unresolved_dispute = any(
            dispute.get("bookingId") == transaction.get("bookingId") and dispute.get("status") != "Resolved"
            for dispute in state.get("disputes", [])
        )
        if unresolved_dispute:
            transaction["depositStatus"] = "Held - dispute under review"
            transaction["depositReleaseStatus"] = "Held - dispute under review"
            transaction["ownerPayoutStatus"] = "Pending dispute review"


def password_hash(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120000)
    return salt.hex(), digest.hex()


def verify_password(password, salt_hex, digest_hex):
    try:
        salt = bytes.fromhex(salt_hex)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120000)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def register_account(name, email, password):
    name = str(name or "").strip()
    email = str(email or "").strip().lower()
    password = str(password or "")
    if len(name) < 2 or len(name) > 80 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("Enter a name and a valid email address.")
    if len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise ValueError("Use at least 8 characters with at least one letter and one number.")

    def create(state):
        if any(str(user.get("email", "")).lower() == email for user in state["users"]):
            raise ValueError("An account with that email already exists.")
        salt, digest = password_hash(password)
        user = {
            "id": "user-" + secrets.token_hex(6), "name": name, "email": email,
            "verification": "unverified", "verificationMethod": "", "role": "borrower",
            "emailVerified": False, "initialIdentitySubmitted": False,
            "onboardingCompleted": False, "passwordChanged": True,
            "createdAt": now_iso(), "salt": salt, "hash": digest
        }
        state["users"].append(user)
        return user

    user = DB.update_state(create)
    return user, DB.create_session(user["id"])


def authenticate_account(email, password):
    email = str(email or "").strip().lower()
    state = DB.load()
    user = next((row for row in state["users"] if str(row.get("email", "")).lower() == email), None)
    if not user or not verify_password(str(password or ""), user.get("salt", ""), user.get("hash", "")):
        return None, None
    return user, DB.create_session(user["id"])


def create_email_verification(user_id):
    def issue(state):
        user = next((row for row in state["users"] if row["id"] == user_id), None)
        if not user:
            raise ValueError("Account not found.")
        token = secrets.token_urlsafe(32)
        state.setdefault("emailVerificationTokens", [])
        state["emailVerificationTokens"] = [row for row in state["emailVerificationTokens"] if row["userId"] != user_id]
        state["emailVerificationTokens"].append({
            "userId": user_id, "token": token,
            "expiresAt": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
            "used": False, "createdAt": now_iso()
        })
        state.setdefault("capturedEmails", []).append({
            "id": "email-" + secrets.token_hex(6), "to": user["email"],
            "subject": "Verify your BorrowIT email", "status": "Captured",
            "verificationLink": f"/api/auth/email/verify?token={token}", "createdAt": now_iso()
        })
        return token
    return DB.update_state(issue)


def verify_email_account(token):
    def verify(state):
        row = next((item for item in state.setdefault("emailVerificationTokens", []) if item["token"] == token and not item["used"]), None)
        if not row:
            raise ValueError("Verification token is invalid or already used.")
        if datetime.now(timezone.utc) >= datetime.fromisoformat(row["expiresAt"]):
            raise ValueError("Verification token has expired.")
        user = next((item for item in state["users"] if item["id"] == row["userId"]), None)
        if not user:
            raise ValueError("Account not found.")
        user["emailVerified"] = True
        row["used"] = True
        row["usedAt"] = now_iso()
        return user
    return DB.update_state(verify)

def luhn_valid(number):
    digits = [int(character) for character in str(number) if character.isdigit()]
    if len(digits) < 13 or len(digits) > 19:
        return False
    total = 0
    parity = len(digits) % 2
    for index, digit in enumerate(digits):
        if index % 2 == parity:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return total % 10 == 0

def card_brand(number):
    digits = str(number)
    if digits.startswith("4"):
        return "Visa"
    if digits.startswith(("51", "52", "53", "54", "55")):
        return "Mastercard"
    if digits.startswith(("34", "37")):
        return "American Express"
    return "Card"


def seed_state():
    now = now_iso()
    demo_password_salt, demo_password_hash = password_hash("BorrowIT1")
    users = [
        {"id": "owner-demo", "name": "Jevin Sutariya", "email": "owner@borrowit.demo",
         "verification": "verified", "verificationMethod": "demo", "role": "owner",
         "emailVerified": True, "initialIdentitySubmitted": True, "onboardingCompleted": True,
         "passwordChanged": False, "createdAt": now,
         "salt": demo_password_salt, "hash": demo_password_hash},
        {"id": "borrower-demo", "name": "BorrowIT Student", "email": "borrower@borrowit.demo",
         "verification": "verified", "verificationMethod": "demo", "role": "borrower",
         "emailVerified": True, "initialIdentitySubmitted": True, "onboardingCompleted": True,
         "passwordChanged": False, "createdAt": now,
         "salt": demo_password_salt, "hash": demo_password_hash},
        {"id": "admin-demo", "name": "BorrowIT Reviewer", "email": "admin@borrowit.demo",
         "verification": "verified", "verificationMethod": "manual-test-review", "role": "admin",
         "emailVerified": True, "initialIdentitySubmitted": True, "onboardingCompleted": True,
         "passwordChanged": False, "createdAt": now,
         "salt": demo_password_salt, "hash": demo_password_hash},
    ]
    listings = [
        {"id": "listing-camera", "ownerId": "owner-demo", "name": "DSLR Camera",
         "description": "Canon EOS 250D with lens, battery and carrying case.",
         "keywords": "camera canon photography", "category": "Electronics", "value": 900,
         "mode": "rent", "price": 14, "deposit": 100,
         "availability": "Weekdays and weekends", "pickup": "Hall Building, campus",
         "condition": "Excellent", "distanceKm": 3, "images": [], "image": "", "status": "active", "createdAt": now},
        {"id": "listing-drill", "ownerId": "owner-demo", "name": "Cordless Drill",
         "description": "Cordless drill with battery and charger.",
         "keywords": "drill tool repair", "category": "Tools", "value": 120,
         "mode": "borrow", "price": 0, "deposit": 20,
         "availability": "By arrangement", "pickup": "SGW campus",
         "condition": "Good", "distanceKm": 4, "images": [], "image": "", "status": "active", "createdAt": now},
        {"id": "listing-calculus-book", "ownerId": "admin-demo", "name": "Calculus Textbook",
         "description": "Calculus textbook in good condition with a clean cover.",
         "keywords": "book calculus math textbook", "category": "Books", "value": 70,
         "mode": "borrow", "price": 0, "deposit": 10, "condition": "Good",
         "distanceKm": 2, "availability": "Weekdays and weekends", "pickup": "Concordia library",
         "images": [], "image": "", "status": "active", "createdAt": now},
        {"id": "listing-both-tripod", "ownerId": "borrower-demo", "name": "Travel Tripod",
         "description": "Lightweight tripod available for borrowing or a paid rental.",
         "keywords": "tripod camera photo travel", "category": "Electronics", "value": 180,
         "mode": "both", "price": 6, "deposit": 30, "condition": "Excellent",
         "distanceKm": 5, "availability": "Weekdays and weekends", "pickup": "EV building",
         "images": [], "image": "", "status": "active", "createdAt": now},
    ]
    return {"schemaVersion": 2, "users": users, "listings": listings,
            "requests": [], "bookings": [], "transactions": [], "disputes": [],
            "identitySubmissions": [], "paymentMethods": [], "bankAccounts": [],
            "notifications": [], "notificationPreferences": {},
            "reviews": [], "messages": [
                {"id": "message-demo-1", "listingId": "listing-camera", "senderId": "borrower-demo",
                 "recipientId": "owner-demo", "body": "Is the camera available this weekend?",
                 "createdAt": now, "status": "Unread"},
                {"id": "message-demo-2", "listingId": "listing-camera", "senderId": "owner-demo",
                 "recipientId": "borrower-demo", "body": "Yes, the listing is available this weekend.",
                 "createdAt": now, "status": "Read"}
            ],
            "notifications": [
                {"id": "notification-demo-1", "userId": "borrower-demo", "kind": "message",
                 "title": "New message", "message": "Jevin replied about the DSLR Camera.",
                 "status": "Unread", "createdAt": now, "link": "#/messages"}
            ],
            "deletionRequests": [], "auditLog": [],
            "currentUserId": None}


class Database:
    def __init__(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("""CREATE TABLE IF NOT EXISTS app_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            state_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )""")
        self.conn.execute("""CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id TEXT,
            created_at TEXT NOT NULL
        )""")
        self.create_feature_tables()
        apply_sqlite_migrations(self.conn)
        self.conn.commit()
        row = self.conn.execute("SELECT state_json FROM app_state WHERE id = 1").fetchone()
        if not row:
            self.save(seed_state())
        else:
            try:
                state = json.loads(row["state_json"])
                salt, digest = password_hash("BorrowIT1")
                changed = False
                for user in state.setdefault("users", []):
                    if "initialIdentitySubmitted" not in user:
                        user["initialIdentitySubmitted"] = False
                    if "onboardingCompleted" not in user:
                        user["onboardingCompleted"] = False
                    if str(user.get("email", "")).endswith("@borrowit.demo"):
                        user["salt"] = salt
                        user["hash"] = digest
                        user["emailVerified"] = True
                        user["initialIdentitySubmitted"] = True
                        user["onboardingCompleted"] = True
                        changed = True
                demo = seed_state()
                for demo_user in demo["users"]:
                    if not any(row["id"] == demo_user["id"] for row in state["users"]):
                        state["users"].append(demo_user)
                        changed = True
                for demo_listing in demo["listings"]:
                    if not any(row["id"] == demo_listing["id"] for row in state["listings"]):
                        state["listings"].append(demo_listing)
                        changed = True
                for method in state.setdefault("paymentMethods", []):
                    if str(method.get("maskedLabel", "")).startswith("Test "):
                        method["maskedLabel"] = str(method["maskedLabel"]).replace("Test ", "Demo ", 1)
                        changed = True
                for key in ("notifications", "messages", "reviews", "bankAccounts", "paymentMethods",
                            "identitySubmissions", "deletionRequests", "auditLog"):
                    state.setdefault(key, [])
                if changed:
                    self.save(state)
            except Exception:
                pass

    def create_feature_tables(self):
        statements = [
            """CREATE TABLE IF NOT EXISTS migrations (
                name TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS identity_submissions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                status TEXT NOT NULL,
                document_type TEXT,
                payload_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS payment_methods (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                provider_token TEXT NOT NULL,
                masked_label TEXT NOT NULL,
                is_default INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS bank_accounts (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                provider_token TEXT NOT NULL,
                masked_label TEXT NOT NULL,
                is_default INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                sent_at TEXT
            )""",
            """CREATE TABLE IF NOT EXISTS reviews (
                id TEXT PRIMARY KEY,
                booking_id TEXT NOT NULL,
                reviewer_id TEXT NOT NULL,
                reviewee_id TEXT NOT NULL,
                rating INTEGER NOT NULL,
                text TEXT,
                photos_json TEXT,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                listing_id TEXT,
                sender_id TEXT NOT NULL,
                recipient_id TEXT NOT NULL,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS deletion_requests (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                status TEXT NOT NULL,
                scheduled_at TEXT,
                reasons_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS audit_log (
                id TEXT PRIMARY KEY,
                actor_id TEXT,
                action TEXT NOT NULL,
                target_type TEXT,
                target_id TEXT,
                details TEXT,
                created_at TEXT NOT NULL
            )"""
        ]
        for statement in statements:
            self.conn.execute(statement)

    def update_state(self, callback):
        with self.lock:
            state = self.load()
            result = callback(state)
            self.save(state)
            return result

    def load(self):
        row = self.conn.execute("SELECT state_json FROM app_state WHERE id = 1").fetchone()
        return json.loads(row["state_json"]) if row else seed_state()

    def save(self, state):
        with self.lock:
            normalize_payment_records(state)
            text = json.dumps(state, ensure_ascii=False)
            self.conn.execute(
                """INSERT INTO app_state (id, state_json, updated_at) VALUES (1, ?, ?)
                   ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at""",
                (text, now_iso()),
            )
            self.conn.commit()

    def create_session(self, user_id):
        token = secrets.token_urlsafe(32)
        self.conn.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                           (token, user_id, now_iso()))
        self.conn.commit()
        return token

    def session_user_id(self, token):
        if not token:
            return None
        row = self.conn.execute("SELECT user_id FROM sessions WHERE token = ?", (token,)).fetchone()
        return row["user_id"] if row else None

    def delete_session(self, token):
        if token:
            self.conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            self.conn.commit()


DB = create_database(DB_PATH, settings.database_url, settings.database_type)

def onboarding_incomplete(user):
    return bool(user and not user.get("onboardingCompleted"))

def create_notification(state, user_id, kind, title, message, key):
    state.setdefault("notifications", [])
    if any(row.get("key") == key for row in state["notifications"]):
        return
    state["notifications"].append({
        "id": "notification-" + secrets.token_hex(6),
        "userId": user_id,
        "key": key,
        "kind": kind,
        "title": title,
        "message": message,
        "status": "Captured locally" if not settings.smtp_host else "Pending delivery",
        "createdAt": now_iso(),
        "sentAt": None
    })

def notification_scheduler():
    while True:
        try:
            def generate(state):
                now = datetime.now(timezone.utc)
                for submission in state.setdefault("identitySubmissions", []):
                    if submission.get("status") == "Pending Review" and submission.get("mockIdentity"):
                        auto_review_at = submission.get("autoReviewAt")
                        if auto_review_at:
                            try:
                                due = datetime.fromisoformat(auto_review_at)
                            except ValueError:
                                continue
                            if now >= due:
                                submission["status"] = "Approved"
                                submission["rejectionReason"] = ""
                                submission["reviewedAt"] = now_iso()
                                submission["reviewedBy"] = "automatic-demo-review"
                                account = next((row for row in state["users"] if row["id"] == submission["userId"]), None)
                                if account:
                                    account["verification"] = "verified"
                                    account["verificationMethod"] = "automatic-demo-review"
                                create_notification(
                                    state,
                                    submission["userId"],
                                    "identity-approved",
                                    "Identity review complete",
                                    "The demo identity review was completed. This is not government verification.",
                                    f"identity-approved:{submission['id']}"
                                )
                for booking in state["bookings"]:
                    if booking["status"] in ("active", "returning"):
                        deadline = datetime.fromisoformat(str(booking.get("returnDeadline") or f"{booking['returnDate']}T23:59:59").replace("Z", "+00:00"))
                        due_key = f"due-soon:{booking['id']}:{booking['returnDate']}"
                        overdue_key = f"overdue:{booking['id']}:{booking['returnDate']}"
                        if 0 < (deadline - now).total_seconds() <= 48 * 3600:
                            for user_id in (booking["borrowerId"], booking["ownerId"]):
                                create_notification(state, user_id, "due-soon", "Return due soon",
                                                    f"Booking {booking['id']} is due soon.", due_key)
                        if now > deadline:
                            for user_id in (booking["borrowerId"], booking["ownerId"]):
                                create_notification(state, user_id, "overdue", "Rental overdue",
                                                    f"Booking {booking['id']} is overdue.", overdue_key)
                    if booking["status"] == "approved":
                        pickup = datetime.fromisoformat(f"{booking['pickupDate']}T12:00:00+00:00")
                        pickup_key = f"pickup:{booking['id']}:{booking['pickupDate']}"
                        if 0 < (pickup - now).total_seconds() <= 48 * 3600:
                            for user_id in (booking["borrowerId"], booking["ownerId"]):
                                create_notification(state, user_id, "upcoming-pickup", "Upcoming pickup",
                                                    f"Booking {booking['id']} pickup is approaching.", pickup_key)
            DB.update_state(generate)
        except Exception:
            pass
        threading.Event().wait(10)


class BorrowITHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - - [%s] %s\n" % (self.address_string(), self.log_date_time_string(), fmt % args))

    def session_token(self):
        raw = self.headers.get("Cookie", "")
        parsed = cookies.SimpleCookie(raw)
        morsel = parsed.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def send_json(self, status, payload, set_cookie=None, clear_cookie=False):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if set_cookie:
            cookie = cookies.SimpleCookie()
            cookie[SESSION_COOKIE] = set_cookie
            cookie[SESSION_COOKIE]["httponly"] = True
            cookie[SESSION_COOKIE]["samesite"] = "None" if settings.app_env.lower() in ("streamlit", "production", "prod", "cloud") else "Lax"
            if settings.app_env.lower() in ("streamlit", "production", "prod", "cloud"):
                cookie[SESSION_COOKIE]["secure"] = True
            cookie[SESSION_COOKIE]["path"] = "/"
            self.send_header("Set-Cookie", cookie.output(header="").strip())
        if clear_cookie:
            cookie = cookies.SimpleCookie()
            cookie[SESSION_COOKIE] = ""
            cookie[SESSION_COOKIE]["httponly"] = True
            cookie[SESSION_COOKIE]["samesite"] = "None" if settings.app_env.lower() in ("streamlit", "production", "prod", "cloud") else "Lax"
            if settings.app_env.lower() in ("streamlit", "production", "prod", "cloud"):
                cookie[SESSION_COOKIE]["secure"] = True
            cookie[SESSION_COOKIE]["path"] = "/"
            cookie[SESSION_COOKIE]["expires"] = "Thu, 01 Jan 1970 00:00:00 GMT"
            cookie[SESSION_COOKIE]["max-age"] = 0
            self.send_header("Set-Cookie", cookie.output(header="").strip())
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > 2_000_000:
            raise ValueError("Request body is too large.")
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def current_user(self):
        user_id = DB.session_user_id(self.session_token())
        state = DB.load()
        return user_id, next((item for item in state["users"] if item["id"] == user_id), None), state

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path == "/api/auth/email/verify":
            from urllib.parse import parse_qs
            token = parse_qs(parsed.query).get("token", [""])[0]
            def verify(state):
                row = next((item for item in state.setdefault("emailVerificationTokens", []) if item["token"] == token and not item["used"]), None)
                if not row:
                    raise ValueError("Verification token is invalid or already used.")
                if datetime.now(timezone.utc) >= datetime.fromisoformat(row["expiresAt"]):
                    raise ValueError("Verification token has expired.")
                user = next((item for item in state["users"] if item["id"] == row["userId"]), None)
                if not user:
                    raise ValueError("Account not found.")
                user["emailVerified"] = True
                row["used"] = True
                row["usedAt"] = now_iso()
            try:
                DB.update_state(verify)
            except ValueError as error:
                return self.send_json(400, {"error": str(error)})
            return self.send_json(200, {"ok": True, "emailVerified": True})
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "database": str(DB_PATH)})
        if path == "/api/state":
            state = DB.load()
            user_id = DB.session_user_id(self.session_token())
            state = dict(state)
            state["currentUserId"] = user_id
            for key in ("identitySubmissions", "paymentMethods", "bankAccounts", "notifications",
                        "notificationPreferences", "reviews", "messages", "deletionRequests", "auditLog"):
                state.setdefault(key, [])
                state["identitySubmissions"] = [
                    {key: value for key, value in row.items()
                     if key not in ("documentFront", "documentBack", "facePhoto")}
                    for row in state["identitySubmissions"]
                ]
                state["paymentMethods"] = [
                    {key: value for key, value in row.items() if key != "providerToken"}
                    for row in state["paymentMethods"]
                ]
                state["bankAccounts"] = [
                    {key: value for key, value in row.items() if key != "providerToken"}
                    for row in state["bankAccounts"]
                ]
                state.pop("offlineOperations", None)
            state["users"] = [
                {key: value for key, value in user.items() if key not in ("salt", "hash", "password")}
                for user in state["users"]
            ]
            return self.send_json(200, state)
        if path == "/api/payment/config":
            return self.send_json(200, {
                "providerConfigured": bool(settings.stripe_secret_key),
                "provider": "Stripe"
            })
        if path == "/api/identity/config":
            return self.send_json(200, {
                "providerConfigured": bool(settings.identity_provider_api_key),
                "provider": settings.identity_provider
            })
        if path == "/api/identity/submissions":
            user_id, user, state = self.current_user()
            if not user:
                return self.send_json(401, {"error": "Sign in required."})
            is_reviewer = user.get("role") in ("support", "admin")
            rows = state.setdefault("identitySubmissions", [])
            visible = rows if is_reviewer else [row for row in rows if row["userId"] == user_id]
            if not is_reviewer:
                visible = [{key: value for key, value in row.items() if key not in ("documentFront", "documentBack", "facePhoto")} for row in visible]
            return self.send_json(200, {"submissions": visible})
        if path == "/api/payments":
            user_id, user, state = self.current_user()
            if not user:
                return self.send_json(401, {"error": "Sign in required."})
            return self.send_json(200, {
                "paymentMethods": [{key: value for key, value in row.items() if key != "providerToken"}
                                   for row in state.setdefault("paymentMethods", []) if row["userId"] == user_id],
                "bankAccounts": [{key: value for key, value in row.items() if key != "providerToken"}
                                 for row in state.setdefault("bankAccounts", []) if row["userId"] == user_id]
            })
        if path == "/api/notifications":
            user_id, user, state = self.current_user()
            if not user:
                return self.send_json(401, {"error": "Sign in required."})
            return self.send_json(200, {"notifications": [row for row in state.setdefault("notifications", []) if row["userId"] == user_id]})
        if path == "/api/messages":
            user_id, user, state = self.current_user()
            if not user:
                return self.send_json(401, {"error": "Sign in required."})
            return self.send_json(200, {"messages": [row for row in state.setdefault("messages", []) if user_id in (row["senderId"], row["recipientId"])]})
        if path == "/api/message-candidates":
            user_id, user, state = self.current_user()
            if not user:
                return self.send_json(401, {"error": "Sign in required."})
            recipients = []
            for candidate in state["users"]:
                if candidate["id"] == user_id:
                    continue
                eligible = []
                for listing in state["listings"]:
                    if listing.get("status") != "active":
                        continue
                    if listing.get("ownerId") == candidate["id"]:
                        eligible.append(listing)
                        continue
                    if listing.get("ownerId") != user_id:
                        continue
                    involved = any(
                        request.get("listingId") == listing["id"] and request.get("borrowerId") == candidate["id"]
                        for request in state.setdefault("requests", [])
                    ) or any(
                        booking.get("listingId") == listing["id"] and booking.get("borrowerId") == candidate["id"]
                        for booking in state.setdefault("bookings", [])
                    ) or any(
                        message.get("listingId") == listing["id"] and (
                            (message.get("senderId") == user_id and message.get("recipientId") == candidate["id"]) or
                            (message.get("senderId") == candidate["id"] and message.get("recipientId") == user_id)
                        )
                        for message in state.setdefault("messages", [])
                    )
                    if involved:
                        eligible.append(listing)
                if eligible:
                    recipients.append({
                        "id": candidate["id"],
                        "name": candidate.get("name", ""),
                        "username": candidate.get("username", ""),
                        "email": candidate.get("email", ""),
                        "profilePhoto": candidate.get("profilePhoto", ""),
                        "listings": [
                            {
                                "id": listing["id"],
                                "name": listing.get("name", ""),
                                "image": listing.get("coverPhoto") or
                                         ((listing.get("images") or [""])[0]) or
                                         listing.get("image") or "",
                                "category": listing.get("category", "")
                            }
                            for listing in eligible
                        ]
                    })
            return self.send_json(200, {"recipients": recipients})
        if path.startswith("/src/") or path.startswith("/Photos/") or path.startswith("/img/") or path in (
            "/", "/index.html", "/BorrowIT.html", "/tests/browser-test-runner.html",
            "/tests/browser-test-runner.js", "/service-worker.js"
        ):
            target = ROOT / (path.lstrip("/") if path != "/" else "index.html")
            if not target.exists() or ROOT not in target.resolve().parents:
                return self.send_json(404, {"error": "Not found"})
            content = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(str(target))[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        return self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        try:
            body = self.read_json()
            allowed_during_onboarding = {
                "/api/auth/login", "/api/auth/logout", "/api/auth/register",
                "/api/auth/email/resend", "/api/auth/email/verify",
                "/api/identity/submit", "/api/identity/draft"
            }
            _, onboard_user, _ = self.current_user()
            if onboarding_incomplete(onboard_user) and path not in allowed_during_onboarding:
                return self.send_json(403, {"error": "Complete identity submission before using application features."})
            if path == "/api/offline-sync":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                operations = body.get("operations", [])
                if not isinstance(operations, list) or len(operations) > 50:
                    return self.send_json(400, {"error": "Send up to 50 offline operations at a time."})

                def sync(state):
                    results = []
                    processed = state.setdefault("offlineOperations", [])
                    for operation in operations:
                        operation_id = str(operation.get("id", "")).strip()
                        booking_id = str(operation.get("bookingId", "")).strip()
                        phase = str(operation.get("phase", "")).strip()
                        if not operation_id or not booking_id or phase not in ("pickup", "return"):
                            results.append({"id": operation_id, "status": "failed", "error": "Invalid offline operation."})
                            continue
                        previous = next((row for row in processed if row["id"] == operation_id), None)
                        if previous:
                            results.append(previous["result"])
                            continue
                        booking = next((row for row in state["bookings"] if row["id"] == booking_id), None)
                        if not booking or user_id not in (booking["borrowerId"], booking["ownerId"]):
                            result = {"id": operation_id, "status": "failed", "error": "Booking not found or access denied."}
                        elif phase == "pickup" and booking["status"] not in ("approved", "active"):
                            result = {"id": operation_id, "status": "failed", "error": "Pickup is no longer available."}
                        elif phase == "return" and booking["status"] not in ("active", "returning", "disputed"):
                            result = {"id": operation_id, "status": "failed", "error": "Return is no longer available."}
                        else:
                            role = "owner" if booking["ownerId"] == user_id else "borrower"
                            exchange_key = f"{phase}Exchange"
                            if operation.get("type") == "code-exchange":
                                codes = booking.get(f"{phase}Codes") or {}
                                other_role = "borrower" if role == "owner" else "owner"
                                if operation.get("enteredCode") != codes.get(other_role):
                                    result = {"id": operation_id, "status": "failed", "error": "The handover code does not match."}
                                else:
                                    booking.setdefault(exchange_key, {})[role] = True
                                    if phase == "return" and all(booking[exchange_key].get(item) for item in ("owner", "borrower")):
                                        booking["status"] = "returning"
                                    result = {"id": operation_id, "status": "synchronized", "booking": booking}
                            else:
                                checks = operation.get("checks")
                                if not isinstance(checks, dict) or not all(isinstance(value, bool) for value in checks.values()):
                                    result = {"id": operation_id, "status": "failed", "error": "Checklist data is invalid."}
                                elif not all(checks.values()):
                                    result = {"id": operation_id, "status": "failed", "error": "Complete the checklist before synchronizing."}
                                else:
                                    booking.setdefault(f"{phase}Checks", {})[role] = checks
                                    booking.setdefault(f"{phase}Confirmed", {})[role] = True
                                    both_confirmed = all(booking[f"{phase}Confirmed"].get(item) for item in ("owner", "borrower"))
                                    if phase == "pickup" and both_confirmed:
                                        booking["status"] = "active"
                                    if phase == "return" and both_confirmed and not any(
                                        dispute.get("bookingId") == booking_id and dispute.get("status") != "Resolved"
                                        for dispute in state.get("disputes", [])
                                    ):
                                        booking["status"] = "done"
                                    result = {"id": operation_id, "status": "synchronized", "booking": booking}
                        processed.append({"id": operation_id, "result": result, "createdAt": now_iso()})
                        results.append(result)
                    state["offlineOperations"] = processed[-1000:]
                    return results

                results = DB.update_state(sync)
                return self.send_json(200, {"results": results})
            if path == "/api/admin/seed":
                user_id, user, _ = self.current_user()
                if not user or user.get("role") != "admin":
                    return self.send_json(403, {"error": "Only an administrator can seed demo data."})
                def seed(state):
                    demo = seed_state()
                    for demo_user in demo["users"]:
                        if not any(row["id"] == demo_user["id"] for row in state["users"]):
                            state["users"].append(demo_user)
                    for demo_listing in demo["listings"]:
                        if not any(row["id"] == demo_listing["id"] for row in state["listings"]):
                            state["listings"].append(demo_listing)
                    for key in ("identitySubmissions", "paymentMethods", "bankAccounts", "notifications",
                                "reviews", "messages", "deletionRequests", "auditLog"):
                        state.setdefault(key, [])
                    for demo_message in demo["messages"]:
                        if not any(row["id"] == demo_message["id"] for row in state["messages"]):
                            state["messages"].append(demo_message)
                    for demo_notification in demo["notifications"]:
                        if not any(row["id"] == demo_notification["id"] for row in state["notifications"]):
                            state["notifications"].append(demo_notification)
                    return True
                DB.update_state(seed)
                return self.send_json(200, {"ok": True})
            if path == "/api/auth/register":
                try:
                    user, token = register_account(body.get("name"), body.get("email"), body.get("password"))
                except ValueError as error:
                    return self.send_json(409 if "already exists" in str(error) else 400, {"error": str(error)})
                return self.send_json(201, {"ok": True, "user": {k: v for k, v in user.items() if k not in ("salt", "hash", "password")},
                                            "currentUserId": user["id"]}, set_cookie=token)
            if path == "/api/auth/login":
                user, token = authenticate_account(body.get("email"), body.get("password"))
                if not user:
                    return self.send_json(401, {"error": "Email or password is incorrect."})
                safe = {k: v for k, v in user.items() if k not in ("salt", "hash", "password")}
                return self.send_json(200, {"ok": True, "user": safe, "currentUserId": user["id"]}, set_cookie=token)
            if path == "/api/auth/logout":
                token = self.session_token()
                DB.delete_session(token)
                return self.send_json(200, {"ok": True}, clear_cookie=True)
            if path == "/api/auth/email/resend":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                def resend(state):
                    token = secrets.token_urlsafe(32)
                    state.setdefault("emailVerificationTokens", [])
                    state["emailVerificationTokens"] = [row for row in state["emailVerificationTokens"] if row["userId"] != user_id]
                    state["emailVerificationTokens"].append({
                        "userId": user_id, "token": token,
                        "expiresAt": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
                        "used": False, "createdAt": now_iso()
                    })
                    state.setdefault("capturedEmails", []).append({
                        "id": "email-" + secrets.token_hex(6), "to": user["email"],
                        "subject": "Verify your BorrowIT email",
                        "body": "Use the verification token issued in this development session.",
                        "verificationLink": f"/api/auth/email/verify?token={token}",
                        "status": "Captured", "createdAt": now_iso()
                    })
                    return token
                token = DB.update_state(resend)
                return self.send_json(200, {"captured": True, "expiresInHours": 24})
            if path == "/api/auth/email/verify":
                token = str(body.get("token", "")).strip()
                def verify(state):
                    row = next((item for item in state.setdefault("emailVerificationTokens", []) if item["token"] == token and not item["used"]), None)
                    if not row:
                        raise ValueError("Verification token is invalid or already used.")
                    if datetime.now(timezone.utc) >= datetime.fromisoformat(row["expiresAt"]):
                        raise ValueError("Verification token has expired.")
                    user = next((item for item in state["users"] if item["id"] == row["userId"]), None)
                    if not user:
                        raise ValueError("Account not found.")
                    user["emailVerified"] = True
                    row["used"] = True
                    row["usedAt"] = now_iso()
                    return user["id"]
                try:
                    DB.update_state(verify)
                except ValueError as error:
                    return self.send_json(400, {"error": str(error)})
                return self.send_json(200, {"ok": True})
            if path == "/api/auth/password/change":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                current_password = str(body.get("currentPassword", ""))
                new_password = str(body.get("newPassword", ""))
                if not verify_password(current_password, user.get("salt", ""), user.get("hash", "")):
                    return self.send_json(403, {"error": "Current password is incorrect."})
                if len(new_password) < 8 or not any(character.isalpha() for character in new_password) or not any(character.isdigit() for character in new_password):
                    return self.send_json(400, {"error": "Use at least 8 characters with at least one letter and one number."})
                def change_password(state):
                    account = next((row for row in state["users"] if row["id"] == user_id), None)
                    salt, digest = password_hash(new_password)
                    account["salt"] = salt
                    account["hash"] = digest
                    account["passwordChanged"] = True
                    account["securityChangedAt"] = now_iso()
                    state.setdefault("auditLog", []).append({
                        "id": "audit-" + secrets.token_hex(6), "actorId": user_id,
                        "action": "password.changed", "targetType": "user", "targetId": user_id,
                        "details": "Password changed after re-authentication.", "createdAt": now_iso()
                    })
                DB.update_state(change_password)
                return self.send_json(200, {"ok": True})
            if path == "/api/auth/reset-request":
                return self.send_json(501, {"error": "Password reset requires an email provider and recovery-token configuration."})
            if path == "/api/notifications/read":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                notification_id = str(body.get("notificationId", "")).strip()
                def mark_read(state):
                    notification = next((row for row in state.setdefault("notifications", []) if row["id"] == notification_id and row["userId"] == user_id), None)
                    if not notification:
                        raise PermissionError("Notification not found.")
                    notification["status"] = "Read"
                    notification["readAt"] = now_iso()
                    return notification
                try:
                    notification = DB.update_state(mark_read)
                except PermissionError as error:
                    return self.send_json(403, {"error": str(error)})
                return self.send_json(200, {"notification": notification})
            if path == "/api/notifications/read-all":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                def mark_all(state):
                    count = 0
                    for notification in state.setdefault("notifications", []):
                        if notification["userId"] == user_id and notification["status"] != "Read":
                            notification["status"] = "Read"
                            notification["readAt"] = now_iso()
                            count += 1
                    return count
                count = DB.update_state(mark_all)
                return self.send_json(200, {"count": count})
            if path == "/api/identity/draft":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                def save_draft(state):
                    state.setdefault("identitySubmissions", [])
                    existing = next((row for row in state["identitySubmissions"] if row["userId"] == user_id and row["status"] == "Draft"), None)
                    draft = {
                        "id": existing["id"] if existing else "identity-draft-" + secrets.token_hex(6),
                        "userId": user_id,
                        "fullName": str(body.get("fullName", ""))[:80],
                        "documentType": str(body.get("documentType", ""))[:40],
                        "documentNumberLast4": str(body.get("documentNumberLast4", ""))[:4],
                        "documentFront": str(body.get("documentFront", ""))[:900000],
                        "documentBack": str(body.get("documentBack", ""))[:900000],
                        "facePhoto": str(body.get("facePhoto", ""))[:900000],
                        "status": "Draft",
                        "updatedAt": now_iso()
                    }
                    if existing:
                        state["identitySubmissions"][state["identitySubmissions"].index(existing)] = draft
                    else:
                        state["identitySubmissions"].append(draft)
                    return draft
                draft = DB.update_state(save_draft)
                return self.send_json(200, {"draft": draft})
            if path == "/api/identity/submit":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                if not user.get("emailVerified"):
                    return self.send_json(403, {"error": "Verify your email before submitting identity information."})
                full_name = str(body.get("fullName", "")).strip()
                document_type = str(body.get("documentType", "")).strip()
                document_number_last4 = str(body.get("documentNumberLast4", "")).strip()
                mock_identity = body.get("mockIdentity") is True
                if len(full_name) < 2 or document_type not in (
                    "Passport", "National ID", "National identity card",
                    "Driver's licence", "Other supported government identification"
                ):
                    return self.send_json(400, {"error": "Complete the name and choose a supported document type."})
                if not mock_identity:
                    return self.send_json(400, {"error": "This demo requires explicitly marked mock/test identity evidence."})
                if not document_number_last4.isdigit() or len(document_number_last4) != 4:
                    return self.send_json(400, {"error": "Enter only the final four digits of the test document number."})
                if not str(body.get("documentFront", "")).startswith("data:image/"):
                    return self.send_json(400, {"error": "Upload a front identification image."})
                if not str(body.get("facePhoto", "")).startswith("data:image/"):
                    return self.send_json(400, {"error": "Upload a selfie/face image."})
                def submit(state):
                    state.setdefault("identitySubmissions", [])
                    existing = next((row for row in state["identitySubmissions"] if row["userId"] == user_id and row["status"] in ("Pending Review", "Resubmission Required", "Not Submitted")), None)
                    submission = {
                        "id": existing["id"] if existing else "identity-" + secrets.token_hex(6),
                        "userId": user_id, "fullName": full_name, "documentType": document_type,
                        "documentNumberLast4": document_number_last4, "mockIdentity": True,
                        "documentFront": str(body.get("documentFront", ""))[:900000],
                        "documentBack": str(body.get("documentBack", ""))[:900000],
                        "facePhoto": str(body.get("facePhoto", ""))[:900000],
                        "status": "Pending Review", "rejectionReason": "",
                        "autoReviewAt": (datetime.now(timezone.utc) + timedelta(seconds=60)).isoformat(),
                        "submittedAt": now_iso(), "updatedAt": now_iso()
                    }
                    if existing:
                        state["identitySubmissions"][state["identitySubmissions"].index(existing)] = submission
                    else:
                        state["identitySubmissions"].append(submission)
                    account = next((row for row in state["users"] if row["id"] == user_id), None)
                    if account:
                        account["initialIdentitySubmitted"] = True
                        account["onboardingCompleted"] = True
                        account["onboardingSubmittedAt"] = submission["submittedAt"]
                        account["profilePhoto"] = submission["facePhoto"]
                        account["verification"] = "pending"
                    state.setdefault("auditLog", []).append({"id": "audit-" + secrets.token_hex(6), "actorId": user_id,
                                                               "action": "identity.submitted", "targetType": "user", "targetId": user_id,
                                                               "details": "Mock/test identity submitted for manual review.", "createdAt": now_iso()})
                    return submission
                submission = DB.update_state(submit)
                return self.send_json(201, {"submission": submission})
            if path == "/api/identity/review":
                user_id, user, _ = self.current_user()
                if not user or user.get("role") not in ("support", "admin"):
                    return self.send_json(403, {"error": "Only authorized verification reviewers can review submissions."})
                submission_id = str(body.get("submissionId", "")).strip()
                decision = str(body.get("decision", "")).strip()
                reason = str(body.get("reason", "")).strip()[:500]
                if decision not in ("Approved", "Rejected", "Resubmission Required"):
                    return self.send_json(400, {"error": "Choose Approved, Rejected, or Resubmission Required."})
                def review(state):
                    rows = state.setdefault("identitySubmissions", [])
                    submission = next((row for row in rows if row["id"] == submission_id), None)
                    if not submission:
                        raise ValueError("Identity submission not found.")
                    submission["status"] = decision
                    submission["rejectionReason"] = reason
                    submission["updatedAt"] = now_iso()
                    reviewed_user = next((row for row in state["users"] if row["id"] == submission["userId"]), None)
                    if reviewed_user:
                        reviewed_user["verification"] = "verified" if decision == "Approved" else ("pending" if decision == "Resubmission Required" else "unsuccessful")
                        reviewed_user["verificationMethod"] = "manual-test-review" if decision == "Approved" else ""
                    state.setdefault("auditLog", []).append({"id": "audit-" + secrets.token_hex(6), "actorId": user_id,
                                                               "action": "identity.reviewed", "targetType": "identitySubmission", "targetId": submission_id,
                                                               "details": decision, "createdAt": now_iso()})
                    return submission
                try:
                    submission = DB.update_state(review)
                except ValueError as error:
                    return self.send_json(404, {"error": str(error)})
                return self.send_json(200, {"submission": submission})
            if path == "/api/payments/method":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                if not verify_password(str(body.get("paymentPassword", "")), user.get("salt", ""), user.get("hash", "")):
                    return self.send_json(403, {"error": "Re-enter your account password to manage payment methods."})
                kind = str(body.get("kind", "")).strip()
                if kind not in ("card", "bank"):
                    return self.send_json(400, {"error": "Choose card or bank."})
                if kind == "card":
                    holder = str(body.get("cardholderName", "")).strip()
                    card_number = "".join(character for character in str(body.get("cardNumber", "")) if character.isdigit())
                    cvv = str(body.get("cvv", "")).strip()
                    expiry_month = str(body.get("expiryMonth", "")).strip()
                    expiry_year = str(body.get("expiryYear", "")).strip()
                    if len(holder) < 2:
                        return self.send_json(400, {"error": "Enter the cardholder name."})
                    if not luhn_valid(card_number):
                        return self.send_json(400, {"error": "Enter a valid card number."})
                    if not cvv.isdigit() or len(cvv) not in (3, 4):
                        return self.send_json(400, {"error": "Enter a 3 or 4 digit security code."})
                    try:
                        month = int(expiry_month)
                        year = int(expiry_year)
                    except ValueError:
                        return self.send_json(400, {"error": "Enter a valid expiration month and year."})
                    if month < 1 or month > 12:
                        return self.send_json(400, {"error": "Enter a valid expiration month."})
                    now = datetime.now(timezone.utc)
                    if year < now.year or (year == now.year and month < now.month):
                        return self.send_json(400, {"error": "The card expiration date has passed."})
                    if str(body.get("testOnly", "")).lower() not in ("true", "1", "yes"):
                        return self.send_json(400, {"error": "Only controlled fake test payment data may be added."})
                    last4 = card_number[-4:]
                    expiry = f"{month:02d}/{str(year)[-2:]}"
                    brand = card_brand(card_number)
                    city = str(body.get("city", "")).strip()
                    province = str(body.get("province", "")).strip()
                    postal_code = str(body.get("postalCode", "")).strip()
                    country = str(body.get("country", "")).strip()
                    address = str(body.get("billingAddress", "")).strip()
                    if not all((address, city, province, postal_code, country)):
                        return self.send_json(400, {"error": "Complete the billing address, city, province/state, postal code, and country."})
                    def add_card(state):
                        rows = state.setdefault("paymentMethods", [])
                        if body.get("isDefault") or not rows:
                            for row in rows:
                                if row["userId"] == user_id:
                                    row["isDefault"] = False
                        row = {"id": "pm-" + secrets.token_hex(6), "userId": user_id, "kind": "card",
                               "providerToken": "SIM_" + secrets.token_hex(12), "maskedLabel": f"{brand} •••• •••• •••• {last4}",
                               "brand": brand, "last4": last4, "cardholderName": holder, "expiry": expiry,
                               "billingAddress": address[:200], "city": city[:80], "province": province[:80],
                               "postalCode": postal_code[:20], "country": country[:80], "status": "Simulation only",
                               "isDefault": bool(body.get("isDefault") or not rows), "createdAt": now_iso()}
                        rows.append(row)
                        return row
                    row = DB.update_state(add_card)
                    return self.send_json(201, {"method": {key: value for key, value in row.items() if key not in ("providerToken",)}})
                holder = str(body.get("holderName", "")).strip()
                last4 = str(body.get("last4", "")).strip()
                if len(holder) < 2 or not last4.isdigit() or len(last4) != 4:
                    return self.send_json(400, {"error": "Use a test holder name and 4-digit account last four."})
                def add_bank(state):
                    rows = state.setdefault("bankAccounts", [])
                    if body.get("isDefault") or not rows:
                        for row in rows:
                            if row["userId"] == user_id:
                                row["isDefault"] = False
                    row = {"id": "ba-" + secrets.token_hex(6), "userId": user_id,
                           "providerToken": "SIM_" + secrets.token_hex(12), "maskedLabel": f"Test bank •••• {last4}",
                           "holderName": holder, "status": "Simulation only",
                           "isDefault": bool(body.get("isDefault") or not rows), "createdAt": now_iso()}
                    rows.append(row)
                    return row
                row = DB.update_state(add_bank)
                return self.send_json(201, {"method": {key: value for key, value in row.items() if key not in ("providerToken",)}})
            if path == "/api/payments/method/delete":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                if not verify_password(str(body.get("paymentPassword", "")), user.get("salt", ""), user.get("hash", "")):
                    return self.send_json(403, {"error": "Re-enter your account password to remove payment methods."})
                method_id = str(body.get("methodId", "")).strip()
                def remove_method(state):
                    for key in ("paymentMethods", "bankAccounts"):
                        for row in list(state.setdefault(key, [])):
                            if row["id"] == method_id and row["userId"] == user_id:
                                state[key].remove(row)
                                return row
                    raise ValueError("Payment or payout method not found.")
                try:
                    DB.update_state(remove_method)
                except ValueError as error:
                    return self.send_json(404, {"error": str(error)})
                return self.send_json(200, {"ok": True})
            if path == "/api/payments/method/update":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                if not verify_password(str(body.get("paymentPassword", "")), user.get("salt", ""), user.get("hash", "")):
                    return self.send_json(403, {"error": "Re-enter your account password to update payment methods."})
                method_id = str(body.get("methodId", "")).strip()
                def update_method(state):
                    rows = state.setdefault("paymentMethods", [])
                    method = next((row for row in rows if row["id"] == method_id and row["userId"] == user_id), None)
                    if not method:
                        raise ValueError("Payment method not found.")
                    if "billingAddress" in body:
                        method["billingAddress"] = str(body["billingAddress"])[:200]
                    if "city" in body:
                        method["city"] = str(body["city"])[:80]
                    if "province" in body:
                        method["province"] = str(body["province"])[:80]
                    if "postalCode" in body:
                        method["postalCode"] = str(body["postalCode"])[:20]
                    if "country" in body:
                        method["country"] = str(body["country"])[:80]
                    if body.get("isDefault"):
                        for row in rows:
                            if row["userId"] == user_id:
                                row["isDefault"] = row["id"] == method_id
                    return method
                try:
                    method = DB.update_state(update_method)
                except ValueError as error:
                    return self.send_json(404, {"error": str(error)})
                safe = {key: value for key, value in method.items() if key != "providerToken"}
                return self.send_json(200, {"method": safe})
            if path == "/api/reviews":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                booking_id = str(body.get("bookingId", "")).strip()
                rating = int(body.get("rating", 0))
                text = str(body.get("text", "")).strip()[:1200]
                if rating < 1 or rating > 5:
                    return self.send_json(400, {"error": "Rating must be from 1 to 5."})
                def add_review(state):
                    booking = next((row for row in state["bookings"] if row["id"] == booking_id), None)
                    if not booking or user_id not in (booking["borrowerId"], booking["ownerId"]):
                        raise PermissionError("Only a transaction participant can review.")
                    if booking["status"] != "done":
                        raise ValueError("Reviews are allowed only after a completed transaction.")
                    reviewee_id = booking["ownerId"] if user_id == booking["borrowerId"] else booking["borrowerId"]
                    if any(row["bookingId"] == booking_id and row["reviewerId"] == user_id for row in state.setdefault("reviews", [])):
                        raise ValueError("You already submitted a review for this transaction.")
                    row = {"id": "review-" + secrets.token_hex(6), "bookingId": booking_id,
                           "reviewerId": user_id, "revieweeId": reviewee_id, "rating": rating,
                           "text": text, "photos": [], "status": "Visible", "createdAt": now_iso()}
                    state["reviews"].append(row)
                    return row
                try:
                    row = DB.update_state(add_review)
                except (PermissionError, ValueError) as error:
                    return self.send_json(403 if isinstance(error, PermissionError) else 400, {"error": str(error)})
                return self.send_json(201, {"review": row})
            if path == "/api/reviews/report":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                review_id = str(body.get("reviewId", "")).strip()
                reason = str(body.get("reason", "")).strip()[:500]
                def report(state):
                    review = next((row for row in state.setdefault("reviews", []) if row["id"] == review_id), None)
                    if not review:
                        raise ValueError("Review not found.")
                    review.setdefault("reports", []).append({"reportedBy": user_id, "reason": reason, "createdAt": now_iso()})
                    return review
                try:
                    review = DB.update_state(report)
                except ValueError as error:
                    return self.send_json(404, {"error": str(error)})
                return self.send_json(200, {"ok": True})
            if path == "/api/messages":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                recipient_id = str(body.get("recipientId", "")).strip()
                listing_id = str(body.get("listingId", "")).strip()
                body_text = str(body.get("body", "")).strip()
                if not recipient_id or len(body_text) < 1 or len(body_text) > 2000:
                    return self.send_json(400, {"error": "Choose a recipient and enter a 1 to 2000 character message."})
                if recipient_id == user_id:
                    return self.send_json(400, {"error": "Choose another recipient."})
                def send_message(state):
                    listing = next((row for row in state["listings"] if row["id"] == listing_id), None)
                    if not listing:
                        raise ValueError("Select a valid listing item.")
                    if listing.get("status") != "active":
                        raise ValueError("This listing is not eligible for messaging.")
                    recipient = next((row for row in state["users"] if row["id"] == recipient_id), None)
                    if not recipient:
                        raise ValueError("Select a valid recipient.")
                    relationship = listing.get("ownerId") == recipient_id
                    if not relationship and listing.get("ownerId") == user_id:
                        relationship = any(
                            request.get("listingId") == listing_id and request.get("borrowerId") == recipient_id
                            for request in state.setdefault("requests", [])
                        ) or any(
                            booking.get("listingId") == listing_id and booking.get("borrowerId") == recipient_id
                            for booking in state.setdefault("bookings", [])
                        ) or any(
                            message.get("listingId") == listing_id and (
                                (message.get("senderId") == user_id and message.get("recipientId") == recipient_id) or
                                (message.get("senderId") == recipient_id and message.get("recipientId") == user_id)
                            )
                            for message in state.setdefault("messages", [])
                        )
                    if not relationship:
                        raise PermissionError("The recipient and listing are not eligible for this conversation.")
                    if user["verification"] != "verified":
                        raise PermissionError("Identity verification is required before chatting.")
                    row = {"id": "message-" + secrets.token_hex(6), "listingId": listing_id,
                           "senderId": user_id, "recipientId": recipient_id,
                           "body": body_text, "createdAt": now_iso()}
                    state.setdefault("messages", []).append(row)
                    return row
                try:
                    row = DB.update_state(send_message)
                except (ValueError, PermissionError) as error:
                    return self.send_json(400 if isinstance(error, ValueError) else 403, {"error": str(error)})
                return self.send_json(201, {"message": row})
            if path == "/api/extensions/request":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                booking_id = str(body.get("bookingId", "")).strip()
                new_return_date = str(body.get("newReturnDate", "")).strip()
                def request_extension(state):
                    booking = next((row for row in state["bookings"] if row["id"] == booking_id), None)
                    if not booking or booking["borrowerId"] != user_id or booking["status"] not in ("active", "returning"):
                        raise PermissionError("Only the borrower of an active booking can request an extension.")
                    if not new_return_date or new_return_date <= booking["returnDate"]:
                        raise ValueError("Choose a new return date after the current return date.")
                    booking.setdefault("extensions", []).append({"id": "extension-" + secrets.token_hex(6),
                        "requestedBy": user_id, "newReturnDate": new_return_date,
                        "status": "Pending", "createdAt": now_iso()})
                    return booking["extensions"][-1]
                try:
                    extension = DB.update_state(request_extension)
                except (PermissionError, ValueError) as error:
                    return self.send_json(403 if isinstance(error, PermissionError) else 400, {"error": str(error)})
                return self.send_json(201, {"extension": extension})
            if path == "/api/extensions/respond":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                booking_id = str(body.get("bookingId", "")).strip()
                extension_id = str(body.get("extensionId", "")).strip()
                decision = str(body.get("decision", "")).strip()
                if decision not in ("Approved", "Rejected"):
                    return self.send_json(400, {"error": "Choose Approved or Rejected."})
                def respond(state):
                    booking = next((row for row in state["bookings"] if row["id"] == booking_id), None)
                    if not booking or booking["ownerId"] != user_id:
                        raise PermissionError("Only the listing owner can respond to an extension.")
                    if booking.get("status") not in ("active", "returning") or (
                        booking.get("returnConfirmed", {}).get("owner") and
                        booking.get("returnConfirmed", {}).get("borrower")
                    ):
                        raise ValueError("Extension requests are unavailable after the return handover.")
                    extension = next((row for row in booking.setdefault("extensions", []) if row["id"] == extension_id), None)
                    if not extension or extension["status"] != "Pending":
                        raise ValueError("Extension request not found or already resolved.")
                    extension["status"] = decision
                    extension["respondedAt"] = now_iso()
                    if decision == "Approved":
                        booking["returnDate"] = extension["newReturnDate"]
                        booking["returnDeadline"] = f"{extension['newReturnDate']}T23:59:59"
                    return extension
                try:
                    extension = DB.update_state(respond)
                except (PermissionError, ValueError) as error:
                    return self.send_json(403 if isinstance(error, PermissionError) else 400, {"error": str(error)})
                return self.send_json(200, {"extension": extension})
            if path == "/api/account/deletion-request":
                user_id, user, _ = self.current_user()
                if not user:
                    return self.send_json(401, {"error": "Sign in required."})
                def request_deletion(state):
                    reasons = []
                    if any(row["status"] in ("approved", "unavailable", "active", "returning", "disputed") and user_id in (row["borrowerId"], row["ownerId"]) for row in state["bookings"]):
                        reasons.append("Active or overdue booking")
                    if any(row["status"] != "Resolved" and user_id in (row["borrowerId"], row["ownerId"]) for row in state["disputes"]):
                        reasons.append("Unresolved dispute")
                    if any(row.get("ownerPayoutStatus") == "Pending return confirmation" or row["paymentStatus"] == "Not processed" for row in state["transactions"] if user_id in (row["borrowerId"], row["ownerId"])):
                        reasons.append("Pending refund, payment, deposit, or settlement")
                    if reasons:
                        return None, reasons
                    request = {"id": "deletion-" + secrets.token_hex(6), "userId": user_id, "status": "Scheduled",
                               "scheduledAt": ((datetime.now(timezone.utc) + timedelta(days=30)).replace(microsecond=0).isoformat()),
                               "deleteAfter": "one-month-retention-period", "createdAt": now_iso(), "updatedAt": now_iso(),
                               "reasons": []}
                    state.setdefault("deletionRequests", []).append(request)
                    user["deletionRequested"] = True
                    state.setdefault("auditLog", []).append({"id": "audit-" + secrets.token_hex(6), "actorId": user_id,
                                                               "action": "account.deletion_requested", "targetType": "user", "targetId": user_id,
                                                               "details": "Six-month retention schedule recorded.", "createdAt": now_iso()})
                    return request, []
                request, reasons = DB.update_state(request_deletion)
                if reasons:
                    return self.send_json(409, {"error": "Account deletion is blocked.", "reasons": reasons})
                return self.send_json(202, {"request": request})
            if path == "/api/payment/method":
                if not settings.stripe_secret_key:
                    return self.send_json(503, {"error": "A payment provider is not configured. No card or bank details were accepted."})
                return self.send_json(501, {"error": "Payment tokenization is configured only through the provider-hosted component."})
            if path == "/api/identity/start":
                if not settings.identity_provider_api_key:
                    return self.send_json(503, {"error": "Identity verification provider credentials are not configured."})
                return self.send_json(501, {"error": "Identity verification requires a provider-hosted verification session."})
            if path == "/api/state":
                user_id = DB.session_user_id(self.session_token())
                if not user_id:
                    return self.send_json(401, {"error": "Sign in before saving changes."})
                incoming = body
                def merge(state):
                    state["currentUserId"] = user_id
                    master_users = {row["id"]: row for row in state["users"]}
                    for row in incoming.get("users", []):
                        master = master_users.get(row["id"])
                        if not master:
                            continue
                        if row["id"] == user_id:
                            for key in ("name", "profilePhoto", "notificationPreferences", "emailVerified"):
                                if key in row:
                                    master[key] = row[key]
                                elif key == "profilePhoto" and "profilePhoto" in master:
                                    master.pop("profilePhoto", None)
                    for listing in incoming.get("listings", []):
                        existing = next((row for row in state["listings"] if row["id"] == listing.get("id")), None)
                        if existing:
                            if existing["ownerId"] != user_id and user_id not in (existing["ownerId"],):
                                continue
                            listing["ownerId"] = existing["ownerId"]
                        elif listing.get("ownerId") != user_id:
                            continue
                    state["listings"] = incoming.get("listings", state["listings"])
                    incoming_requests = incoming.get("requests", [])
                    existing_requests = {row["id"]: row for row in state["requests"]}
                    merged_requests = list(state["requests"])
                    for request in incoming_requests:
                        old = existing_requests.get(request["id"])
                        if old:
                            if request["status"] in ("pending", "declined", "cancelled", "unavailable"):
                                if request["status"] == "declined" and old["status"] == "pending" and request.get("ownerId") != user_id:
                                    continue
                            if request["status"] == "approved" and old["status"] == "pending":
                                if request.get("ownerId") != user_id:
                                    continue
                            existing_index = next((index for index, row in enumerate(merged_requests) if row["id"] == old["id"]), None)
                            if existing_index is not None:
                                merged_requests[existing_index] = request
                        elif request.get("borrowerId") == user_id:
                            listing = next((row for row in incoming.get("listings", state["listings"]) if row["id"] == request.get("listingId")), None)
                            if listing and listing.get("ownerId") != user_id:
                                merged_requests.insert(0, request)
                    state["requests"] = merged_requests
                    incoming_bookings = incoming.get("bookings", [])
                    merged_bookings = list(state["bookings"])
                    existing_bookings = {row["id"]: row for row in state["bookings"]}
                    approved = [row for row in state["bookings"] if row["status"] in ("approved", "active", "returning", "disputed")]
                    for booking in incoming_bookings:
                        old = existing_bookings.get(booking["id"])
                        if old:
                            if user_id not in (old["ownerId"], old["borrowerId"]):
                                continue
                            existing_index = next((index for index, row in enumerate(merged_bookings) if row["id"] == old["id"]), None)
                            if existing_index is not None:
                                merged_bookings[existing_index] = booking
                        elif booking.get("ownerId") == user_id:
                            conflict = any(other["listingId"] == booking["listingId"] and
                                           other["pickupDate"] < booking["returnDate"] and
                                           booking["pickupDate"] < other["returnDate"]
                                           for other in approved)
                            if not conflict:
                                merged_bookings.insert(0, booking)
                                approved.append(booking)
                    state["bookings"] = merged_bookings
                    incoming_transactions = incoming.get("transactions", [])
                    merged_transactions = list(state["transactions"])
                    for transaction in incoming_transactions:
                        old = next((row for row in merged_transactions if row["id"] == transaction["id"]), None)
                        if old:
                            if user_id in (old["ownerId"], old["borrowerId"]):
                                index = merged_transactions.index(old)
                                merged_transactions[index] = transaction
                        elif user_id in (transaction.get("ownerId"), transaction.get("borrowerId")):
                            merged_transactions.insert(0, transaction)
                    state["transactions"] = merged_transactions
                    incoming_disputes = incoming.get("disputes", [])
                    merged_disputes = list(state["disputes"])
                    for dispute in incoming_disputes:
                        old = next((row for row in merged_disputes if row["id"] == dispute["id"]), None)
                        if old:
                            if user_id in (old["ownerId"], old["borrowerId"]):
                                index = merged_disputes.index(old)
                                merged_disputes[index] = dispute
                        elif user_id in (dispute.get("ownerId"), dispute.get("borrowerId")):
                            merged_disputes.insert(0, dispute)
                    state["disputes"] = merged_disputes
                    for key in ("identitySubmissions", "paymentMethods", "bankAccounts", "notifications",
                                "notificationPreferences", "reviews", "messages", "deletionRequests", "auditLog"):
                        state.setdefault(key, [])
                    state.setdefault("schemaVersion", 2)
                DB.update_state(merge)
                return self.send_json(200, {"ok": True})
            if path == "/api/disputes/resolve":
                user_id = DB.session_user_id(self.session_token())
                state = DB.load()
                actor = next((item for item in state["users"] if item["id"] == user_id), None)
                if not actor or actor.get("role") not in ("support", "admin"):
                    return self.send_json(403, {"error": "Only authorized support staff can resolve disputes."})
                dispute = next((item for item in state["disputes"] if item["id"] == body.get("disputeId")), None)
                if not dispute or dispute["status"] == "Resolved":
                    return self.send_json(404, {"error": "Dispute not found or already resolved."})
                dispute["status"] = "Resolved"
                dispute["resolution"] = str(body.get("resolution", ""))[:1200]
                dispute["resolvedAt"] = now_iso()
                dispute["resolvedBy"] = user_id
                DB.save(state)
                return self.send_json(200, {"ok": True, "dispute": dispute})
            return self.send_json(404, {"error": "Not found"})
        except json.JSONDecodeError:
            return self.send_json(400, {"error": "Invalid JSON."})
        except Exception as error:
            return self.send_json(400, {"error": str(error)})

    def do_PUT(self):
        if urlparse(self.path).path == "/api/state":
            return self.do_POST()


if __name__ == "__main__":
    if settings.notification_scheduler_enabled:
        scheduler = threading.Thread(target=notification_scheduler, daemon=True, name="borrowit-notifications")
        scheduler.start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), BorrowITHandler)
    print(f"BorrowIT server listening on http://localhost:{PORT}")
    print(f"SQLite database: {DB_PATH}")
    server.serve_forever()
