
import os
import hmac
import hashlib
import secrets

from datetime import datetime, timedelta, timezone
from firebase_admin import firestore

from app.services.otp_email import generate_otp, send_otp


OTP_EXPIRY = int(os.getenv("OTP_EXPIRY_MINUTES", "5"))
RESEND_SECONDS = int(os.getenv("OTP_RESEND_SECONDS", "60"))
MAX_ATTEMPTS = int(os.getenv("OTP_MAX_ATTEMPTS", "5"))
MAX_REQUESTS = int(os.getenv("OTP_MAX_REQUESTS_PER_HOUR", "5"))


class OTPError(Exception):
    pass


class OTPRateLimitError(OTPError):
    pass


def get_db():
    return firestore.client(database_id="invoiceflow")


def normalize_email(email):
    return email.strip().lower()


def get_secret():
    return os.environ["OTP_SECRET"].encode()


def get_document_id(email, purpose):

    value = f"{normalize_email(email)}:{purpose}"

    return hmac.new(
        get_secret(),
        value.encode(),
        hashlib.sha256
    ).hexdigest()


def hash_otp(challenge_id, otp):

    return hmac.new(
        get_secret(),
        f"otp:{challenge_id}:{otp}".encode(),
        hashlib.sha256
    ).hexdigest()


def create_otp(email, purpose):

    if purpose not in ("signup", "forgot-password"):
        raise OTPError("Invalid purpose")

    email = normalize_email(email)

    db = get_db()

    otp = generate_otp()
    challenge_id = secrets.token_urlsafe(32)

    document_id = get_document_id(email, purpose)

    doc_ref = db.collection(
        "otp_verifications"
    ).document(document_id)

    @firestore.transactional
    def reserve_otp(transaction):

        now = datetime.now(timezone.utc)

        snapshot = doc_ref.get(transaction=transaction)

        request_count = 0
        window_start = now

        if snapshot.exists:

            data = snapshot.to_dict()

            last_sent = data.get("created_at")

            if last_sent and (
                now - last_sent
            ).total_seconds() < RESEND_SECONDS:

                raise OTPRateLimitError(
                    "Please wait before requesting another OTP."
                )

            previous_window = data.get("window_start")

            if previous_window and (
                now - previous_window
            ).total_seconds() < 3600:

                window_start = previous_window
                request_count = data.get("request_count", 0)

            if request_count >= MAX_REQUESTS:

                raise OTPRateLimitError(
                    "Too many OTP requests. Try again later."
                )

        transaction.set(doc_ref, {
            "email": email,
            "purpose": purpose,
            "challenge_id": challenge_id,
            "otp_hash": hash_otp(challenge_id, otp),
            "created_at": now,
            "expires_at": now + timedelta(minutes=OTP_EXPIRY),
            "attempts": 0,
            "used": False,
            "delivery_status": "pending",
            "window_start": window_start,
            "request_count": request_count + 1
        })

    reserve_otp(db.transaction())

    try:

        send_otp(email, otp, purpose)

    except Exception:

        @firestore.transactional
        def mark_failed(transaction):

            snapshot = doc_ref.get(transaction=transaction)

            if snapshot.exists:

                data = snapshot.to_dict()

                if data.get("challenge_id") == challenge_id:

                    transaction.update(doc_ref, {
                        "delivery_status": "failed",
                        "used": True
                    })

        mark_failed(db.transaction())

        raise OTPError("Unable to send verification email.")

    @firestore.transactional
    def mark_sent(transaction):

        snapshot = doc_ref.get(transaction=transaction)

        if snapshot.exists:

            data = snapshot.to_dict()

            if data.get("challenge_id") == challenge_id:

                transaction.update(doc_ref, {
                    "delivery_status": "sent"
                })

    mark_sent(db.transaction())

    return challenge_id


def verify_otp(challenge_id, email, otp, purpose):

    if purpose not in ("signup", "forgot-password"):
        return False

    if len(otp) != 6 or not otp.isascii() or not otp.isdigit():
        return False

    email = normalize_email(email)

    db = get_db()

    doc_ref = db.collection(
        "otp_verifications"
    ).document(get_document_id(email, purpose))

    @firestore.transactional
    def verify(transaction):

        snapshot = doc_ref.get(transaction=transaction)

        if not snapshot.exists:
            return False

        data = snapshot.to_dict()

        if data.get("challenge_id") != challenge_id:
            return False

        if data.get("email") != email:
            return False

        if data.get("purpose") != purpose:
            return False

        if data.get("used"):
            return False

        if data.get("delivery_status") != "sent":
            return False

        if datetime.now(timezone.utc) >= data["expires_at"]:
            return False

        if data.get("attempts", 0) >= MAX_ATTEMPTS:
            return False

        entered_hash = hash_otp(challenge_id, otp)

        if not hmac.compare_digest(
            entered_hash,
            data["otp_hash"]
        ):

            transaction.update(doc_ref, {
                "attempts": data.get("attempts", 0) + 1
            })

            return False

        transaction.update(doc_ref, {
            "used": True,
            "verified_at": datetime.now(timezone.utc)
        })

        return True

    return verify(db.transaction())
