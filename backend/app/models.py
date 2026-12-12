from datetime import datetime, timezone

from sqlalchemy import (
    Column, Integer, String, Text,
    DateTime, ForeignKey, UniqueConstraint,
    CheckConstraint, Index
)

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, index=True)
    phone = Column(String(20), unique=True, index=True)
    display_name = Column(String(100), nullable=False)
    avatar = Column(String(500), nullable=True)
    bio = Column(String(250), default="Available")
    last_seen = Column(DateTime, default=utc_now)
    created_at = Column(DateTime, default=utc_now)

    __table_args__ = (
        CheckConstraint(
            "username IS NOT NULL OR phone IS NOT NULL"
        ),
    )


class Contact(Base):
    __tablename__ = "contacts"

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    contact_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    nickname = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=utc_now)

    __table_args__ = (
        UniqueConstraint("owner_id", "contact_id"),
        CheckConstraint("owner_id != contact_id"),
    )


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True)
    type = Column(String(10), nullable=False)
    name = Column(String(100), nullable=True)
    avatar = Column(String(500), nullable=True)
    direct_key = Column(String(100), unique=True)

    created_by = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )

    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(
        DateTime, default=utc_now, onupdate=utc_now
    )

    __table_args__ = (
        CheckConstraint("type IN ('direct', 'group')"),
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"

    id = Column(Integer, primary_key=True)

    conversation_id = Column(
        Integer, ForeignKey("conversations.id"), nullable=False
    )

    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )

    role = Column(String(10), default="member", nullable=False)
    joined_at = Column(DateTime, default=utc_now)

    __table_args__ = (
        UniqueConstraint("conversation_id", "user_id"),
        CheckConstraint("role IN ('admin', 'member')"),
    )


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True)

    conversation_id = Column(
        Integer, ForeignKey("conversations.id"), nullable=False
    )

    sender_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )

    content = Column(Text, nullable=False)
    message_type = Column(String(20), default="text")
    client_id = Column(String(100), nullable=True)

    reply_to_id = Column(
        Integer, ForeignKey("messages.id"), nullable=True
    )

    attachment_url = Column(String(500), nullable=True)

    created_at = Column(DateTime, default=utc_now)
    edited_at = Column(DateTime, nullable=True)

    __table_args__ = (
        UniqueConstraint("sender_id", "client_id"),
        Index(
            "ix_messages_conversation_created",
            "conversation_id",
            "created_at"
        ),
    )


class MessageReceipt(Base):
    __tablename__ = "message_receipts"

    id = Column(Integer, primary_key=True)

    message_id = Column(
        Integer, ForeignKey("messages.id"), nullable=False
    )

    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )

    delivered_at = Column(DateTime, nullable=True)
    read_at = Column(DateTime, nullable=True)

    __table_args__ = (
        UniqueConstraint("message_id", "user_id"),
    )


class MessageReaction(Base):
    __tablename__ = "message_reactions"

    id = Column(Integer, primary_key=True)

    message_id = Column(
        Integer, ForeignKey("messages.id"), nullable=False
    )

    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )

    emoji = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=utc_now)

    __table_args__ = (
        UniqueConstraint("message_id", "user_id"),
    )


class LoginSession(Base):
    __tablename__ = "sessions"

    id = Column(String(64), primary_key=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    created_at = Column(DateTime, default=utc_now)
    expires_at = Column(DateTime, nullable=False)
    revoked_at = Column(DateTime, nullable=True)


from sqlalchemy import LargeBinary


class MessageAttachment(Base):
    __tablename__ = "message_attachments"

    message_id = Column(
        Integer,
        ForeignKey("messages.id"),
        primary_key=True
    )

    filename = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    size = Column(Integer, nullable=False)
    data = Column(LargeBinary, nullable=False)

    created_at = Column(DateTime, default=utc_now)
