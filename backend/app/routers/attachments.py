from urllib.parse import quote

from fastapi import (
    APIRouter, Depends, HTTPException,
    UploadFile, File, Response
)
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.security import get_current_user

from app.models import (
    Message,
    MessageAttachment,
    MessageReceipt,
    utc_now
)

from app.services.chat import (
    require_member,
    serialize_message
)

from app.services.messaging import member_ids
from app.websocket.manager import manager


router = APIRouter(
    prefix="/attachments",
    tags=["Attachments"]
)

MAX_SIZE = 8 * 1024 * 1024


def detect_image(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"

    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"

    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"

    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"

    return None


@router.post("/{conversation_id}", status_code=201)
async def upload_attachment(
    conversation_id: int,
    file: UploadFile = File(...),
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation, _ = require_member(
        db, conversation_id, user.id
    )

    try:
        content = await file.read(MAX_SIZE + 1)
    finally:
        await file.close()

    if len(content) > MAX_SIZE:
        raise HTTPException(
            413, "Maximum attachment size is 8 MB"
        )

    if not content:
        raise HTTPException(400, "File is empty")

    filename = (file.filename or "attachment")
    filename = filename.replace("\\", "/").split("/")[-1]
    filename = "".join(
        c for c in filename if c.isprintable()
    )[:255] or "attachment"

    image_type = detect_image(content)

    message = Message(
        conversation_id=conversation_id,
        sender_id=user.id,
        content=filename,
        message_type="image" if image_type else "file"
    )

    db.add(message)
    db.flush()

    message.attachment_url = f"/attachments/{message.id}"

    db.add(MessageAttachment(
        message_id=message.id,
        filename=filename,
        mime_type=image_type or "application/octet-stream",
        size=len(content),
        data=content
    ))

    targets = member_ids(db, conversation_id)

    for uid in targets:
        if uid != user.id:
            db.add(MessageReceipt(
                message_id=message.id,
                user_id=uid
            ))

    conversation.updated_at = utc_now()

    db.commit()
    db.refresh(message)

    result = serialize_message(db, message)

    await manager.broadcast(targets, {
        "type": "message.new",
        "message": result
    })

    return result


@router.get("/{message_id}")
def download_attachment(
    message_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    message = db.get(Message, message_id)

    if not message:
        raise HTTPException(404, "Attachment not found")

    require_member(
        db, message.conversation_id, user.id
    )

    attachment = db.get(MessageAttachment, message_id)

    if not attachment:
        raise HTTPException(404, "Attachment not found")

    filename = quote(attachment.filename, safe="")

    return Response(
        content=attachment.data,
        media_type=attachment.mime_type,
        headers={
            "Content-Disposition": (
                "attachment; filename*=UTF-8''" + filename
            ),
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store"
        }
    )
