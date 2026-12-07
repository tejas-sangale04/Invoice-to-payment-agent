from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from firebase_admin import auth
from pydantic import BaseModel

from app.services.admin_service import (
    assign_role,
    list_users,
    update_user_status,
)

router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
)


class RoleRequest(BaseModel):
    role: Literal["staff", "manager"]


class StatusRequest(BaseModel):
    disabled: bool


def require_admin(
    authorization: Annotated[str | None, Header()] = None,
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
        )

    token = authorization.split(" ", 1)[1]

    try:
        decoded_token = auth.verify_id_token(
            token,
            check_revoked=True,
        )

        user = auth.get_user(decoded_token["uid"])

    except (
        auth.InvalidIdTokenError,
        auth.ExpiredIdTokenError,
        auth.RevokedIdTokenError,
        auth.UserDisabledError,
        auth.UserNotFoundError,
    ) as err:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        ) from err

    claims = user.custom_claims or {}

    if (
        user.disabled
        or not user.email_verified
        or decoded_token.get("role") != "admin"
        or claims.get("role") != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator access required",
        )

    return decoded_token


AdminUser = Annotated[dict, Depends(require_admin)]


@router.get("/users")
def get_users(admin: AdminUser):
    return {"users": list_users()}


@router.patch("/users/{uid}/role")
def change_role(
    uid: str,
    request: RoleRequest,
    admin: AdminUser,
):
    if uid == admin["uid"]:
        raise HTTPException(
            status_code=400,
            detail="Cannot modify your own role",
        )

    try:
        user = assign_role(uid, request.role)

        return {
            "message": "Role assigned successfully",
            "user": user,
        }

    except auth.UserNotFoundError as err:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        ) from err

    except ValueError as err:
        raise HTTPException(
            status_code=400,
            detail=str(err),
        ) from err


@router.patch("/users/{uid}/status")
def change_status(
    uid: str,
    request: StatusRequest,
    admin: AdminUser,
):
    if uid == admin["uid"]:
        raise HTTPException(
            status_code=400,
            detail="Cannot modify your own account status",
        )

    try:
        user = update_user_status(uid, request.disabled)

        return {
            "message": "Account status updated successfully",
            "user": user,
        }

    except auth.UserNotFoundError as err:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        ) from err

    except ValueError as err:
        raise HTTPException(
            status_code=400,
            detail=str(err),
        ) from err
