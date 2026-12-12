from fastapi import HTTPException
from sqlalchemy import select

from app.models import (
    User,
    ConversationMember,
    Message,
    MessageReceipt,
    MessageReaction,
    utc_now
)

from app.services.chat import (
    require_member,
    serialize_message
)


def member_ids(db, conversation_id):
    return [
        row[0]
        for row in db.query(
            ConversationMember.user_id
        ).filter_by(
            conversation_id=conversation_id
        ).all()
    ]


def visible_users(db, user_id):
    conversations = select(
        ConversationMember.conversation_id
    ).where(
        ConversationMember.user_id == user_id
    )

    return {
        row[0]
        for row in db.query(
            ConversationMember.user_id
        ).filter(
            ConversationMember.conversation_id.in_(
                conversations
            ),
            ConversationMember.user_id != user_id
        ).all()
    }


def create_message(
    db,
    user_id,
    conversation_id,
    content,
    client_id,
    reply_to_id=None
):
    conversation, _ = require_member(
        db, conversation_id, user_id
    )

    content = content.strip()

    if not content:
        raise HTTPException(400, "Message cannot be empty")

    if len(content) > 10000:
        raise HTTPException(400, "Message is too long")

    if not client_id:
        raise HTTPException(400, "Client ID required")

    existing = db.query(Message).filter_by(
        sender_id=user_id,
        client_id=client_id
    ).first()

    if existing:
        if existing.conversation_id != conversation_id:
            raise HTTPException(409, "Duplicate client ID")

        return serialize_message(db, existing), False

    if reply_to_id is not None:
        original = db.get(Message, reply_to_id)

        if (
            not original
            or original.conversation_id != conversation_id
        ):
            raise HTTPException(400, "Invalid reply message")

    message = Message(
        conversation_id=conversation_id,
        sender_id=user_id,
        content=content,
        message_type="text",
        client_id=client_id,
        reply_to_id=reply_to_id
    )

    db.add(message)
    db.flush()

    for member_id in member_ids(db, conversation_id):
        if member_id != user_id:
            db.add(MessageReceipt(
                message_id=message.id,
                user_id=member_id
            ))

    conversation.updated_at = utc_now()

    db.commit()
    db.refresh(message)

    return serialize_message(db, message), True


def update_receipts(
    db,
    user_id,
    conversation_id,
    message_ids,
    status
):
    require_member(db, conversation_id, user_id)

    messages = db.query(Message).filter(
        Message.conversation_id == conversation_id,
        Message.id.in_(message_ids)
    ).all()

    changed = []

    for message in messages:
        if message.sender_id == user_id:
            continue

        receipt = db.query(MessageReceipt).filter_by(
            message_id=message.id,
            user_id=user_id
        ).first()

        if receipt is None:
            continue

        updated = False
        now = utc_now()

        if receipt.delivered_at is None:
            receipt.delivered_at = now
            updated = True

        if status == "read" and receipt.read_at is None:
            receipt.read_at = now
            updated = True

        if updated:
            changed.append(message)

    db.commit()

    return [
        serialize_message(db, message)
        for message in changed
    ]


def toggle_reaction(
    db,
    user_id,
    conversation_id,
    message_id,
    emoji
):
    require_member(db, conversation_id, user_id)

    message = db.get(Message, message_id)

    if (
        not message
        or message.conversation_id != conversation_id
    ):
        raise HTTPException(404, "Message not found")

    reaction = db.query(MessageReaction).filter_by(
        message_id=message_id,
        user_id=user_id
    ).first()

    if reaction:
        if not emoji or reaction.emoji == emoji:
            db.delete(reaction)
        else:
            reaction.emoji = emoji

    elif emoji:
        db.add(MessageReaction(
            message_id=message_id,
            user_id=user_id,
            emoji=emoji
        ))

    db.commit()

    return serialize_message(db, message)
