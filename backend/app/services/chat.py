from fastapi import HTTPException

from app.models import (
    User,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    MessageReaction
)

from app.routers.auth import serialize_user


def timestamp(value):
    return value.isoformat() + "Z" if value else None


def require_member(db, conversation_id, user_id):
    conversation = db.get(
        Conversation, conversation_id
    )

    member = db.query(ConversationMember).filter_by(
        conversation_id=conversation_id,
        user_id=user_id
    ).first()

    if not conversation or not member:
        raise HTTPException(
            404, "Conversation not found"
        )

    return conversation, member


def require_admin(db, conversation_id, user_id):
    conversation, member = require_member(
        db, conversation_id, user_id
    )

    if conversation.type != "group":
        raise HTTPException(400, "Not a group")

    if member.role != "admin":
        raise HTTPException(403, "Admin access required")

    return conversation, member


def serialize_message(db, message):
    sender = db.get(User, message.sender_id)

    receipts = db.query(MessageReceipt).filter_by(
        message_id=message.id
    ).all()

    reactions = db.query(MessageReaction).filter_by(
        message_id=message.id
    ).all()

    status = "sent"

    if receipts and all(r.read_at for r in receipts):
        status = "read"
    elif receipts and all(r.delivered_at for r in receipts):
        status = "delivered"

    reply = None

    if message.reply_to_id:
        original = db.get(Message, message.reply_to_id)

        if original and original.conversation_id == message.conversation_id:
            reply = {
                "id": original.id,
                "content": original.content,
                "sender_id": original.sender_id
            }

    return {
        "id": message.id,
        "conversation_id": message.conversation_id,
        "sender_id": message.sender_id,
        "sender_name": sender.display_name if sender else "Unknown",
        "sender_avatar": sender.avatar if sender else None,
        "content": message.content,
        "message_type": message.message_type,
        "client_id": message.client_id,
        "created_at": timestamp(message.created_at),
        "attachment_url": message.attachment_url,
        "reply_to_id": message.reply_to_id,
        "reply": reply,
        "status": status,
        "receipts": [
            {
                "user_id": r.user_id,
                "delivered_at": timestamp(r.delivered_at),
                "read_at": timestamp(r.read_at)
            }
            for r in receipts
        ],
        "reactions": [
            {
                "user_id": r.user_id,
                "emoji": r.emoji
            }
            for r in reactions
        ]
    }


def serialize_conversation(db, conversation, user_id):
    memberships = db.query(
        ConversationMember
    ).filter_by(
        conversation_id=conversation.id
    ).all()

    members = []

    for membership in memberships:
        person = db.get(User, membership.user_id)

        if person:
            members.append({
                **serialize_user(person),
                "role": membership.role
            })

    name = conversation.name
    avatar = conversation.avatar
    other_user = None

    if conversation.type == "direct":
        other_user = next(
            (m for m in members if m["id"] != user_id),
            None
        )

        if other_user:
            name = other_user["display_name"]
            avatar = other_user["avatar"]

    last_message = db.query(Message).filter_by(
        conversation_id=conversation.id
    ).order_by(
        Message.created_at.desc(),
        Message.id.desc()
    ).first()

    unread_count = db.query(MessageReceipt).join(
        Message,
        Message.id == MessageReceipt.message_id
    ).filter(
        Message.conversation_id == conversation.id,
        MessageReceipt.user_id == user_id,
        MessageReceipt.read_at.is_(None)
    ).count()

    my_membership = next(
        (m for m in memberships if m.user_id == user_id),
        None
    )

    return {
        "id": conversation.id,
        "type": conversation.type,
        "name": name,
        "avatar": avatar,
        "members": members,
        "other_user": other_user,
        "my_role": my_membership.role if my_membership else None,
        "unread_count": unread_count,
        "updated_at": timestamp(conversation.updated_at),
        "last_message": (
            serialize_message(db, last_message)
            if last_message else None
        )
    }
