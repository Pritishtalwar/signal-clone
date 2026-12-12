from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.core.security import get_current_user

from app.models import (
    User,
    Conversation,
    ConversationMember,
    Message
)

from app.services.chat import (
    require_member,
    require_admin,
    serialize_conversation,
    serialize_message
)


router = APIRouter(
    prefix="/conversations",
    tags=["Conversations"]
)


class DirectRequest(BaseModel):
    user_id: int


class GroupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    member_ids: list[int] = Field(default_factory=list)
    avatar: str | None = Field(default=None, max_length=500)


class MemberRequest(BaseModel):
    user_id: int


@router.get("")
def list_conversations(
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversations = db.query(Conversation).join(
        ConversationMember,
        ConversationMember.conversation_id == Conversation.id
    ).filter(
        ConversationMember.user_id == user.id
    ).order_by(
        Conversation.updated_at.desc()
    ).all()

    return [
        serialize_conversation(db, c, user.id)
        for c in conversations
    ]


@router.post("/direct")
def create_direct(
    body: DirectRequest,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if body.user_id == user.id:
        raise HTTPException(400, "Choose another user")

    target = db.get(User, body.user_id)

    if not target:
        raise HTTPException(404, "User not found")

    key = ":".join(
        map(str, sorted([user.id, target.id]))
    )

    existing = db.query(Conversation).filter_by(
        direct_key=key
    ).first()

    if existing:
        return serialize_conversation(
            db, existing, user.id
        )

    conversation = Conversation(
        type="direct",
        direct_key=key,
        created_by=user.id
    )

    db.add(conversation)

    try:
        db.flush()

        db.add_all([
            ConversationMember(
                conversation_id=conversation.id,
                user_id=user.id,
                role="member"
            ),
            ConversationMember(
                conversation_id=conversation.id,
                user_id=target.id,
                role="member"
            )
        ])

        db.commit()
        db.refresh(conversation)

    except IntegrityError:
        db.rollback()

        conversation = db.query(Conversation).filter_by(
            direct_key=key
        ).first()

        if not conversation:
            raise HTTPException(409, "Unable to create conversation")

    return serialize_conversation(
        db, conversation, user.id
    )


@router.post("/group")
def create_group(
    body: GroupRequest,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    name = body.name.strip()

    if not name:
        raise HTTPException(400, "Group name required")

    member_ids = set(body.member_ids)
    member_ids.discard(user.id)

    if not member_ids:
        raise HTTPException(
            400, "Select at least one member"
        )

    if len(member_ids) > 100:
        raise HTTPException(400, "Too many members")

    for member_id in member_ids:
        if not db.get(User, member_id):
            raise HTTPException(
                404, f"User {member_id} not found"
            )

    conversation = Conversation(
        type="group",
        name=name,
        avatar=body.avatar,
        created_by=user.id
    )

    db.add(conversation)
    db.flush()

    db.add(ConversationMember(
        conversation_id=conversation.id,
        user_id=user.id,
        role="admin"
    ))

    for member_id in member_ids:
        db.add(ConversationMember(
            conversation_id=conversation.id,
            user_id=member_id,
            role="member"
        ))

    db.commit()
    db.refresh(conversation)

    return serialize_conversation(
        db, conversation, user.id
    )


@router.get("/{conversation_id}")
def get_conversation(
    conversation_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation, _ = require_member(
        db, conversation_id, user.id
    )

    return serialize_conversation(
        db, conversation, user.id
    )


@router.get("/{conversation_id}/messages")
def get_messages(
    conversation_id: int,
    before: int | None = None,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    require_member(db, conversation_id, user.id)

    query = db.query(Message).filter_by(
        conversation_id=conversation_id
    )

    if before is not None:
        query = query.filter(Message.id < before)

    messages = query.order_by(
        Message.id.desc()
    ).limit(100).all()

    return [
        serialize_message(db, m)
        for m in reversed(messages)
    ]


@router.post("/{conversation_id}/members")
def add_member(
    conversation_id: int,
    body: MemberRequest,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation, _ = require_admin(
        db, conversation_id, user.id
    )

    if not db.get(User, body.user_id):
        raise HTTPException(404, "User not found")

    existing = db.query(
        ConversationMember
    ).filter_by(
        conversation_id=conversation_id,
        user_id=body.user_id
    ).first()

    if not existing:
        db.add(ConversationMember(
            conversation_id=conversation_id,
            user_id=body.user_id,
            role="member"
        ))

        try:
            db.commit()
        except IntegrityError:
            db.rollback()

    return serialize_conversation(
        db, conversation, user.id
    )


@router.delete("/{conversation_id}/members/{member_id}")
def remove_member(
    conversation_id: int,
    member_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation, _ = require_admin(
        db, conversation_id, user.id
    )

    if member_id == user.id:
        raise HTTPException(
            400, "Cannot remove your own admin membership"
        )

    member = db.query(ConversationMember).filter_by(
        conversation_id=conversation_id,
        user_id=member_id
    ).first()

    if not member:
        raise HTTPException(404, "Member not found")

    db.delete(member)
    db.commit()

    return serialize_conversation(
        db, conversation, user.id
    )
