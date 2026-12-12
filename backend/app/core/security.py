import os
import uuid

from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt

from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, LoginSession, utc_now


load_dotenv(Path(__file__).resolve().parents[2] / ".env")

SECRET_KEY = os.environ["JWT_SECRET"]
ALGORITHM = "HS256"
TOKEN_DAYS = 7

bearer = HTTPBearer(auto_error=False)


def issue_token(db: Session, user: User):
    session_id = uuid.uuid4().hex

    expires = datetime.now(timezone.utc) + timedelta(
        days=TOKEN_DAYS
    )

    session = LoginSession(
        id=session_id,
        user_id=user.id,
        expires_at=expires.replace(tzinfo=None)
    )

    db.add(session)

    return jwt.encode(
        {
            "sub": str(user.id),
            "jti": session_id,
            "exp": expires
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def resolve_session(token: str, db: Session):
    error = HTTPException(
        status_code=401,
        detail="Invalid or expired session",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={
                "require": ["sub", "jti", "exp"]
            }
        )

        user_id = int(payload["sub"])
        session_id = payload["jti"]

    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise error

    session = db.get(LoginSession, session_id)

    if (
        session is None
        or session.user_id != user_id
        or session.revoked_at is not None
        or session.expires_at <= utc_now()
    ):
        raise error

    return session


def get_current_session(
    credentials=Depends(bearer),
    db: Session = Depends(get_db)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    return resolve_session(credentials.credentials, db)


def get_current_user(
    session=Depends(get_current_session),
    db: Session = Depends(get_db)
):
    user = db.get(User, session.user_id)

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user
