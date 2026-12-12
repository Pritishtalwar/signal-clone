import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models import User, utc_now

from app.core.security import (
    issue_token,
    get_current_user,
    get_current_session
)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)

MOCK_OTP = "123456"


class OTPRequest(BaseModel):
    identity: str = Field(min_length=3, max_length=50)


class VerifyRequest(OTPRequest):
    otp: str
    display_name: str | None = Field(
        default=None,
        max_length=100
    )
    avatar: str | None = Field(
        default=None,
        max_length=500
    )


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(
        default=None,
        max_length=100
    )
    avatar: str | None = Field(
        default=None,
        max_length=500
    )
    bio: str | None = Field(
        default=None,
        max_length=250
    )


def normalize_identity(identity: str):
    identity = identity.strip().lower()

    if re.fullmatch(r"\+?[0-9]{7,15}", identity):
        return "phone", "+" + identity.lstrip("+")

    if re.fullmatch(
        r"[a-z][a-z0-9_.-]{2,49}",
        identity
    ):
        return "username", identity

    raise HTTPException(
        status_code=400,
        detail="Invalid username or phone number"
    )


def serialize_user(user: User):
    return {
        "id": user.id,
        "username": user.username,
        "phone": user.phone,
        "display_name": user.display_name,
        "avatar": user.avatar,
        "bio": user.bio,
        "last_seen": (
            user.last_seen.isoformat() + "Z"
            if user.last_seen else None
        )
    }


@router.post("/request-otp")
def request_otp(body: OTPRequest):
    _, identity = normalize_identity(body.identity)

    return {
        "message": "Verification code generated",
        "identity": identity,
        "mock_otp": MOCK_OTP
    }


@router.post("/verify-otp")
def verify_otp(
    body: VerifyRequest,
    db: Session = Depends(get_db)
):
    if body.otp != MOCK_OTP:
        raise HTTPException(
            status_code=400,
            detail="Incorrect verification code"
        )

    field, identity = normalize_identity(body.identity)

    user = db.query(User).filter(
        getattr(User, field) == identity
    ).first()

    is_new_user = user is None

    try:
        if is_new_user:
            name = (body.display_name or "").strip()

            if not name:
                raise HTTPException(
                    status_code=400,
                    detail="Display name required for registration"
                )

            user = User(
                **{field: identity},
                display_name=name,
                avatar=body.avatar
            )

            db.add(user)
            db.flush()

        user.last_seen = utc_now()

        token = issue_token(db, user)

        db.commit()
        db.refresh(user)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Account conflict. Please try again."
        )

    return {
        "access_token": token,
        "token_type": "bearer",
        "is_new_user": is_new_user,
        "user": serialize_user(user)
    }


@router.get("/me")
def get_profile(
    user=Depends(get_current_user)
):
    return serialize_user(user)


@router.patch("/me")
def update_profile(
    body: ProfileUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if body.display_name is not None:
        name = body.display_name.strip()

        if not name:
            raise HTTPException(
                status_code=400,
                detail="Display name cannot be empty"
            )

        user.display_name = name

    if "avatar" in body.model_fields_set:
        user.avatar = body.avatar

    if body.bio is not None:
        user.bio = body.bio.strip()

    db.commit()
    db.refresh(user)

    return serialize_user(user)


@router.post("/logout")
def logout(
    session=Depends(get_current_session),
    db: Session = Depends(get_db)
):
    session.revoked_at = utc_now()
    db.commit()

    return {"message": "Logged out successfully"}
