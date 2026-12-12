import asyncio
import os

from typing import Literal

from fastapi import (
    APIRouter,
    WebSocket,
    WebSocketDisconnect,
    HTTPException
)

from pydantic import BaseModel, Field, ValidationError

from app.database import SessionLocal
from app.core.security import resolve_session

from app.models import (
    User,
    Message,
    MessageReceipt,
    ConversationMember,
    utc_now
)

from app.websocket.manager import manager

from app.services.chat import (
    require_member,
    serialize_message,
    timestamp
)

from app.services.messaging import (
    member_ids,
    visible_users,
    create_message,
    update_receipts,
    toggle_reaction
)


router = APIRouter()


class SocketEvent(BaseModel):
    type: Literal[
        "message.send",
        "receipt",
        "typing",
        "reaction",
        "ping"
    ]

    conversation_id: int | None = None
    content: str = Field(default="", max_length=10000)
    client_id: str | None = Field(
        default=None, max_length=100
    )
    reply_to_id: int | None = None
    message_id: int | None = None

    message_ids: list[int] = Field(
        default_factory=list,
        max_length=100
    )

    status: Literal["delivered", "read"] = "delivered"
    active: bool = False
    emoji: str = Field(default="", max_length=50)


@router.websocket("/ws")
async def websocket_endpoint(socket: WebSocket):

    allowed_origins = {
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000"
        ).split(",")
    }

    origin = socket.headers.get("origin")

    if origin and origin not in allowed_origins:
        await socket.close(code=4403)
        return

    await socket.accept()

    connection = None
    user_id = None

    try:
        auth = await asyncio.wait_for(
            socket.receive_json(),
            timeout=10
        )

        if (
            not isinstance(auth, dict)
            or auth.get("type") != "auth"
            or not isinstance(auth.get("token"), str)
        ):
            await socket.close(code=4401)
            return

        token = auth["token"]

        with SessionLocal() as db:
            session = resolve_session(token, db)

            user_id = session.user_id
            user = db.get(User, user_id)

            if user is None:
                await socket.close(code=4401)
                return

            related = visible_users(db, user_id)

            pending_messages = db.query(Message).join(
                MessageReceipt,
                MessageReceipt.message_id == Message.id
            ).join(
                ConversationMember,
                ConversationMember.conversation_id
                == Message.conversation_id
            ).filter(
                MessageReceipt.user_id == user_id,
                MessageReceipt.delivered_at.is_(None),
                ConversationMember.user_id == user_id
            ).order_by(Message.id).limit(200).all()

            pending = [
                serialize_message(db, message)
                for message in pending_messages
            ]

        was_online = manager.is_online(user_id)

        connection = manager.connect(
            user_id, socket, token
        )

        await manager.send(connection, {
            "type": "ready",
            "user_id": user_id,
            "online_users": [
                uid for uid in related
                if manager.is_online(uid)
            ]
        })

        if not was_online:
            await manager.broadcast(related, {
                "type": "presence",
                "user_id": user_id,
                "online": True
            })

        for message in pending:
            await manager.send(connection, {
                "type": "message.new",
                "message": message
            })

        while True:
            raw = None

            try:
                raw = await socket.receive_json()
                event = SocketEvent.model_validate(raw)

                with SessionLocal() as db:
                    resolve_session(token, db)

                    if event.type == "ping":
                        targets = [user_id]
                        packets = [{"type": "pong"}]

                    else:
                        if event.conversation_id is None:
                            raise HTTPException(
                                400,
                                "Conversation ID required"
                            )

                        cid = event.conversation_id

                        require_member(db, cid, user_id)

                        targets = member_ids(db, cid)
                        packets = []

                        if event.type == "message.send":
                            message, created = create_message(
                                db,
                                user_id,
                                cid,
                                event.content,
                                event.client_id,
                                event.reply_to_id
                            )

                            if not created:
                                targets = [user_id]

                            packets.append({
                                "type": "message.new",
                                "message": message
                            })

                        elif event.type == "typing":
                            user = db.get(User, user_id)

                            targets = [
                                uid for uid in targets
                                if uid != user_id
                            ]

                            packets.append({
                                "type": "typing",
                                "conversation_id": cid,
                                "user_id": user_id,
                                "display_name": user.display_name,
                                "active": event.active
                            })

                        elif event.type == "receipt":
                            ids = event.message_ids

                            if not ids and event.message_id:
                                ids = [event.message_id]

                            if not ids:
                                raise HTTPException(
                                    400,
                                    "Message IDs required"
                                )

                            updated = update_receipts(
                                db,
                                user_id,
                                cid,
                                ids,
                                event.status
                            )

                            packets.extend([
                                {
                                    "type": "message.updated",
                                    "message": message
                                }
                                for message in updated
                            ])

                        elif event.type == "reaction":
                            if event.message_id is None:
                                raise HTTPException(
                                    400,
                                    "Message ID required"
                                )

                            message = toggle_reaction(
                                db,
                                user_id,
                                cid,
                                event.message_id,
                                event.emoji
                            )

                            packets.append({
                                "type": "message.updated",
                                "message": message
                            })

                for packet in packets:
                    if event.type == "ping":
                        await manager.send(connection, packet)
                    else:
                        await manager.broadcast(targets, packet)

            except HTTPException as exc:
                if exc.status_code == 401:
                    await socket.close(code=4401)
                    break

                await manager.send(connection, {
                    "type": "error",
                    "message": str(exc.detail),
                    "client_id": (
                        raw.get("client_id")
                        if isinstance(raw, dict) else None
                    )
                })

            except (ValidationError, ValueError):
                await manager.send(connection, {
                    "type": "error",
                    "message": "Invalid event format"
                })

            except WebSocketDisconnect:
                break

    except WebSocketDisconnect:
        pass

    except (HTTPException, asyncio.TimeoutError, ValueError):
        try:
            await socket.close(code=4401)
        except Exception:
            pass

    finally:
        if connection:
            manager.disconnect(connection)

            if not manager.is_online(user_id):
                with SessionLocal() as db:
                    user = db.get(User, user_id)

                    if user:
                        user.last_seen = utc_now()
                        last_seen = timestamp(user.last_seen)
                        related = visible_users(db, user_id)

                        db.commit()
                    else:
                        related = []
                        last_seen = None

                await manager.broadcast(related, {
                    "type": "presence",
                    "user_id": user_id,
                    "online": False,
                    "last_seen": last_seen
                })
