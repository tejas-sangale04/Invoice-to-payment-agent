
import logging
import secrets

from typing import Literal, Annotated
from app.services.firebase import init_firebase
from fastapi import (
    APIRouter,
    HTTPException,
    Header
)

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    SecretStr
)

from firebase_admin import auth

from app.services.otp_service import (
    create_otp,
    verify_otp,
    OTPError,
    OTPRateLimitError
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/otp",
    tags=["OTP Authentication"]
)


class SendOTPRequest(BaseModel):

    email: EmailStr

    purpose: Literal[
        "signup",
        "forgot-password"
    ]


class VerifySignupRequest(BaseModel):

    challenge_id: str = Field(
        min_length=20,
        max_length=128
    )

    otp: str = Field(
        pattern=r"^[0-9]{6}$"
    )


class ResetPasswordRequest(BaseModel):

    email: EmailStr

    challenge_id: str = Field(
        min_length=20,
        max_length=128
    )

    otp: str = Field(
        pattern=r"^[0-9]{6}$"
    )

    new_password: SecretStr


def get_firebase_user(authorization):

    if not authorization or not authorization.startswith("Bearer "):

        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    token = authorization.split(" ", 1)[1]

    try:

        decoded = auth.verify_id_token(
            token,
            check_revoked=True
        )

        return auth.get_user(decoded["uid"])

    except Exception:

        raise HTTPException(
            status_code=401,
            detail="Invalid authentication"
        )


@router.post("/send")
def send_otp_endpoint(
    request: SendOTPRequest,
    authorization: Annotated[str | None, Header()] = None
):

    email = str(request.email).strip().lower()

    generic_message = (
        "If the account is eligible, "
        "a verification code will be sent."
    )

    if request.purpose == "signup":

        user = get_firebase_user(authorization)

        if not user.email or user.email.lower() != email:

            raise HTTPException(
                status_code=403,
                detail="Email does not match authenticated user"
            )

        if user.email_verified:

            raise HTTPException(
                status_code=400,
                detail="Email is already verified"
            )

    else:

        try:

            user = auth.get_user_by_email(email)

            if user.disabled or not user.email_verified:

                return {
                    "message": generic_message,
                    "challenge_id": secrets.token_urlsafe(32)
                }

        except auth.UserNotFoundError:

            return {
                "message": generic_message,
                "challenge_id": secrets.token_urlsafe(32)
            }

    try:

        challenge_id = create_otp(
            email,
            request.purpose
        )

        return {
            "message": generic_message,
            "challenge_id": challenge_id
        }

    except OTPRateLimitError:

        if request.purpose == "forgot-password":

            return {
                "message": generic_message,
                "challenge_id": secrets.token_urlsafe(32)
            }

        raise HTTPException(
            status_code=429,
            detail="Please wait before requesting another OTP."
        )

    except OTPError:

        logger.warning("OTP delivery failed")

        if request.purpose == "forgot-password":

            return {
                "message": generic_message,
                "challenge_id": secrets.token_urlsafe(32)
            }

        raise HTTPException(
            status_code=503,
            detail="Email service temporarily unavailable"
        )


@router.post("/verify-signup")
def verify_signup_endpoint(
    request: VerifySignupRequest,
    authorization: Annotated[str | None, Header()] = None
):

    user = get_firebase_user(authorization)

    if not user.email or user.disabled:

        raise HTTPException(
            status_code=400,
            detail="Account is not eligible"
        )

    if user.email_verified:

        return {
            "message": "Email already verified"
        }

    valid = verify_otp(
        request.challenge_id,
        user.email,
        request.otp,
        "signup"
    )

    if not valid:

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired OTP"
        )

    auth.update_user(
        user.uid,
        email_verified=True
    )

    return {
        "message": "Email verified successfully"
    }


@router.post("/reset-password")
def reset_password_endpoint(
    request: ResetPasswordRequest
):

    password = request.new_password.get_secret_value()

    if not 6 <= len(password) <= 128:

        raise HTTPException(
            status_code=400,
            detail="Password must contain 6 to 128 characters"
        )

    email = str(request.email).strip().lower()

    try:

        user = auth.get_user_by_email(email)

    except auth.UserNotFoundError:

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired OTP"
        )

    if user.disabled or not user.email_verified:

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired OTP"
        )

    valid = verify_otp(
        request.challenge_id,
        email,
        request.otp,
        "forgot-password"
    )

    if not valid:

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired OTP"
        )

    auth.update_user(
        user.uid,
        password=password
    )

    auth.revoke_refresh_tokens(user.uid)

    return {
        "message": "Password reset successfully"
    }
