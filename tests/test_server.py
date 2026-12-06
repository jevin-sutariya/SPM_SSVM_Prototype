import json
import os
import subprocess
import sys
import tempfile
import unittest
import urllib.request
import urllib.error
import uuid
from pathlib import Path


ROOT = str(Path(__file__).resolve().parent.parent)


class ServerSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.port = 8011
        cls.db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        cls.db.close()
        env = os.environ.copy()
        env["BORROWIT_PORT"] = str(cls.port)
        env["BORROWIT_DB_PATH"] = cls.db.name
        cls.server = subprocess.Popen(
            [sys.executable, "server.py"],
            cwd=ROOT,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls._wait_for_server()

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(timeout=5)
        os.unlink(cls.db.name)

    @classmethod
    def _wait_for_server(cls):
        import time
        for _ in range(30):
            try:
                with urllib.request.urlopen(cls.base + "/api/health", timeout=1) as response:
                    if response.status == 200:
                        return
            except Exception:
                time.sleep(0.1)
        raise RuntimeError("Server did not start")

    def request(self, path, method="GET", body=None, cookie=None):
        data = None if body is None else json.dumps(body).encode("utf-8")
        headers = {"Content-Type": "application/json"} if data is not None else {}
        if cookie:
            headers["Cookie"] = cookie
        request = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=3) as response:
                raw = response.read()
                cookies = response.headers.get_all("Set-Cookie") or []
                cookie_value = cookies[0].split(";", 1)[0] if cookies else cookie
                return response.status, json.loads(raw or b"{}"), cookie_value
        except urllib.error.HTTPError as error:
            raw = error.read()
            return error.code, json.loads(raw or b"{}"), cookie

    def login(self):
        status, body, cookie = self.request(
            "/api/auth/login",
            "POST",
            {"email": "borrower@borrowit.demo", "password": "BorrowIT1"},
        )
        self.assertEqual(status, 200)
        return cookie

    def test_health_and_shared_state_are_sanitized(self):
        status, body, _ = self.request("/api/health")
        self.assertEqual(status, 200)
        status, state, _ = self.request("/api/state")
        self.assertEqual(status, 200)
        self.assertIn("users", state)
        for user in state["users"]:
            self.assertNotIn("hash", user)
            self.assertNotIn("salt", user)

    def test_login_and_mock_payment_tokenization(self):
        cookie = self.login()
        status, body, _ = self.request(
            "/api/payments/method",
            "POST",
            {"kind": "card", "cardholderName": "Demo User",
             "cardNumber": "4242424242424242", "cvv": "123",
             "expiryMonth": "12", "expiryYear": "2030",
             "billingAddress": "123 Campus Way", "city": "Montreal",
             "province": "Quebec", "postalCode": "H3G1M8", "country": "Canada",
             "testOnly": "true", "isDefault": True,
             "paymentPassword": "BorrowIT1"},
            cookie,
        )
        self.assertEqual(status, 201)
        self.assertIn("maskedLabel", body["method"])
        self.assertNotIn("providerToken", body["method"])
        self.assertNotIn("cardNumber", body["method"])
        self.assertNotIn("cvv", body["method"])

    def test_identity_submission_requires_mock_identity(self):
        status, body, cookie = self.request(
            "/api/auth/login",
            "POST",
            {"email": "admin@borrowit.demo", "password": "BorrowIT1"},
        )
        self.assertEqual(status, 200)
        status, body, _ = self.request(
            "/api/identity/submit",
            "POST",
            {"fullName": "Test User", "documentType": "Passport",
             "documentNumberLast4": "1234", "mockIdentity": True,
             "documentFront": "data:image/png;base64,ZmFrZQ==",
             "facePhoto": "data:image/png;base64,ZmFrZQ=="},
            cookie,
        )
        self.assertEqual(status, 201)
        self.assertEqual(body["submission"]["status"], "Pending Review")
        self.assertIn("autoReviewAt", body["submission"])

        status, body, _ = self.request(
            "/api/identity/submit",
            "POST",
            {"fullName": "Test User", "documentType": "Passport",
             "documentNumberLast4": "1234", "mockIdentity": False},
            cookie,
        )
        self.assertEqual(status, 400)

    def test_message_candidates_and_valid_listing_relationship(self):
        cookie = self.login()
        status, body, _ = self.request("/api/message-candidates", "GET", cookie=cookie)
        self.assertEqual(status, 200)
        recipients = body["recipients"]
        owner = next((row for row in recipients if row["id"] == "owner-demo"), None)
        self.assertIsNotNone(owner)
        listing = next((row for row in owner["listings"] if row["id"] == "listing-camera"), None)
        self.assertIsNotNone(listing)

        status, body, _ = self.request(
            "/api/messages",
            "POST",
            {"recipientId": "owner-demo", "listingId": "listing-camera", "body": "Is this item available?"},
            cookie,
        )
        self.assertEqual(status, 201)
        self.assertEqual(body["message"]["listingId"], "listing-camera")

        status, body, _ = self.request(
            "/api/messages",
            "POST",
            {"recipientId": "owner-demo", "listingId": "listing-not-found", "body": "Hello"},
            cookie,
        )
        self.assertEqual(status, 400)
        self.assertIn("valid listing", body["error"].lower())

    def test_offline_sync_validates_operations_and_redacts_queue_state(self):
        cookie = self.login()
        status, body, _ = self.request(
            "/api/offline-sync",
            "POST",
            {"operations": [{"id": "offline-invalid-1", "bookingId": "missing", "phase": "return",
                              "evidence": ["data:image/png;base64,private"]}]},
            cookie,
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["results"][0]["status"], "failed")
        status, state, _ = self.request("/api/state", cookie=cookie)
        self.assertEqual(status, 200)
        self.assertNotIn("offlineOperations", state)

    def test_registration_login_logout_email_verification_and_onboarding(self):
        email = f"streamlit-{uuid.uuid4().hex[:10]}@example.edu"
        status, body, cookie = self.request(
            "/api/auth/register", "POST",
            {"name": "Streamlit Member", "email": email, "password": "CampusPass8"},
        )
        self.assertEqual(status, 201)
        self.assertEqual(body["user"]["email"], email)

        status, duplicate, _ = self.request(
            "/api/auth/register", "POST",
            {"name": "Duplicate", "email": email, "password": "CampusPass8"},
        )
        self.assertEqual(status, 409)
        self.assertIn("already exists", duplicate["error"])

        status, _, _ = self.request("/api/auth/email/resend", "POST", {}, cookie)
        self.assertEqual(status, 200)
        status, state, _ = self.request("/api/state", cookie=cookie)
        self.assertEqual(status, 200)
        token = state["emailVerificationTokens"][-1]["token"]
        status, verified, _ = self.request(f"/api/auth/email/verify?token={token}")
        self.assertEqual(status, 200)
        self.assertTrue(verified["emailVerified"])

        status, submission, _ = self.request(
            "/api/identity/submit", "POST",
            {"fullName": "Streamlit Member", "documentType": "Passport",
             "documentNumberLast4": "1234", "mockIdentity": True,
             "documentFront": "data:image/png;base64,ZmFrZQ==",
             "facePhoto": "data:image/png;base64,ZmFrZQ=="}, cookie,
        )
        self.assertEqual(status, 201)
        self.assertEqual(submission["submission"]["status"], "Pending Review")

        status, login_body, login_cookie = self.request(
            "/api/auth/login", "POST",
            {"email": email, "password": "CampusPass8"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(login_body["user"]["email"], email)
        status, _, _ = self.request("/api/auth/logout", "POST", {}, login_cookie)
        self.assertEqual(status, 200)

    def test_password_reset_requires_provider(self):
        status, body, _ = self.request(
            "/api/auth/reset-request",
            "POST",
            {"email": "borrower@borrowit.demo"},
        )
        self.assertEqual(status, 501)
        self.assertIn("email provider", body["error"])

    def test_deletion_request_reports_obligations(self):
        cookie = self.login()
        status, body, _ = self.request("/api/account/deletion-request", "POST", {}, cookie)
        self.assertIn(status, (202, 409))
        if status == 409:
            self.assertTrue(body["reasons"])

    def test_onboarding_blocks_identity_without_verified_email_and_reopens_recovery(self):
        status, body, cookie = self.request(
            "/api/auth/register",
            "POST",
            {"name": "New Onboard User", "email": "onboard@example.edu", "password": "CampusPass8"},
        )
        self.assertEqual(status, 201)
        status, body, _ = self.request(
            "/api/identity/submit",
            "POST",
            {"fullName": "New Onboard User", "documentType": "Passport",
             "documentNumberLast4": "1234", "mockIdentity": True,
             "documentFront": "data:image/png;base64,ZmFrZQ==",
             "facePhoto": "data:image/png;base64,ZmFrZQ=="},
            cookie,
        )
        self.assertEqual(status, 403)
        status, body, _ = self.request("/api/state", "PUT", {"listings": []}, cookie)
        self.assertIn(status, (403,))


if __name__ == "__main__":
    unittest.main()
