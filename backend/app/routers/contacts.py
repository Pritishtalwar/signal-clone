from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models import User, Contact
from app.core.security import get_current_user
from app.routers.auth import serialize_user


router = APIRouter(
    prefix="/contacts",
    tags=["Contacts"]
)


@router.get("/search")
def search_users(
    q: str = "",
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    q = q.strip()

    if not q:
        return []

    users = db.query(User).filter(
        User.id != user.id,
        or_(
            User.display_name.ilike(f"%{q}%"),
            User.username.ilike(f"%{q}%"),
            User.phone.ilike(f"%{q}%")
        )
    ).limit(30).all()

    return [serialize_user(u) for u in users]


@router.get("")
def get_contacts(
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    contacts = db.query(User).join(
        Contact, Contact.contact_id == User.id
    ).filter(
        Contact.owner_id == user.id
    ).order_by(User.display_name).all()

    return [serialize_user(u) for u in contacts]


@router.post("/{contact_id}")
def add_contact(
    contact_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if contact_id == user.id:
        raise HTTPException(400, "Cannot add yourself")

    target = db.get(User, contact_id)

    if not target:
        raise HTTPException(404, "User not found")

    existing = db.query(Contact).filter_by(
        owner_id=user.id,
        contact_id=contact_id
    ).first()

    if not existing:
        db.add(Contact(
            owner_id=user.id,
            contact_id=contact_id
        ))

        try:
            db.commit()
        except IntegrityError:
            db.rollback()

    return serialize_user(target)


@router.delete("/{contact_id}")
def remove_contact(
    contact_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    contact = db.query(Contact).filter_by(
        owner_id=user.id,
        contact_id=contact_id
    ).first()

    if not contact:
        raise HTTPException(404, "Contact not found")

    db.delete(contact)
    db.commit()

    return {"message": "Contact removed"}
