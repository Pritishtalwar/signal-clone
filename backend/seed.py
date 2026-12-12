from datetime import timedelta

from app.database import Base, engine, SessionLocal

from app.models import (
    User,
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    utc_now
)


Base.metadata.create_all(bind=engine)

db = SessionLocal()


def create_user(username, name, avatar):
    user = db.query(User).filter_by(
        username=username
    ).first()

    if not user:
        user = User(
            username=username,
            display_name=name,
            avatar=avatar,
            bio="Hey there! I am using Signal."
        )

        db.add(user)
        db.flush()

    return user


def add_contact(owner, target):
    exists = db.query(Contact).filter_by(
        owner_id=owner.id,
        contact_id=target.id
    ).first()

    if not exists:
        db.add(Contact(
            owner_id=owner.id,
            contact_id=target.id
        ))


def direct_chat(a, b):
    key = ":".join(
        map(str, sorted([a.id, b.id]))
    )

    conversation = db.query(Conversation).filter_by(
        direct_key=key
    ).first()

    if not conversation:
        conversation = Conversation(
            type="direct",
            direct_key=key,
            created_by=a.id
        )

        db.add(conversation)
        db.flush()

        db.add_all([
            ConversationMember(
                conversation_id=conversation.id,
                user_id=a.id
            ),
            ConversationMember(
                conversation_id=conversation.id,
                user_id=b.id
            )
        ])

        db.flush()

    return conversation


def add_messages(conversation, entries, unread=0):
    if db.query(Message).filter_by(
        conversation_id=conversation.id
    ).first():
        return

    members = db.query(ConversationMember).filter_by(
        conversation_id=conversation.id
    ).all()

    for index, (sender, content, minutes) in enumerate(entries):
        created = utc_now() - timedelta(minutes=minutes)

        message = Message(
            conversation_id=conversation.id,
            sender_id=sender.id,
            content=content,
            message_type="text",
            created_at=created
        )

        db.add(message)
        db.flush()

        for member in members:
            if member.user_id != sender.id:
                is_unread = (
                    member.user_id == demo.id
                    and index >= len(entries) - unread
                )

                db.add(MessageReceipt(
                    message_id=message.id,
                    user_id=member.user_id,
                    delivered_at=created,
                    read_at=None if is_unread else created
                ))

        conversation.updated_at = created

    db.flush()


try:
    demo = create_user("demo", "Alex Morgan", "blue")
    aarav = create_user("aarav", "Aarav Sharma", "teal")
    riya = create_user("riya", "Riya Verma", "rose")
    kabir = create_user("kabir", "Kabir Mehta", "green")
    ananya = create_user("ananya", "Ananya Singh", "purple")

    people = [demo, aarav, riya, kabir, ananya]

    for person in people:
        for other in people:
            if person.id != other.id:
                add_contact(person, other)

    db.flush()

    add_messages(
        direct_chat(demo, aarav),
        [
            (aarav, "Hey! How's the project going?", 35),
            (demo, "Going really well. Just finishing the messaging feature.", 30),
            (aarav, "Nice! Is the real-time messaging working?", 25),
            (demo, "Yes, everything is coming together.", 20),
            (demo, "I'll share the updated demo today.", 10),
            (aarav, "That's amazing! Looking forward to it.", 4),
            (aarav, "Perfect! I'll check the latest build.", 2)
        ],
        unread=2
    )

    add_messages(
        direct_chat(demo, riya),
        [
            (riya, "Hey, could you share the design notes?", 90),
            (demo, "Of course! I'll send them shortly.", 75),
            (riya, "Thank you so much! 😊", 60)
        ]
    )

    add_messages(
        direct_chat(demo, kabir),
        [
            (demo, "Hey, how are things?", 150),
            (kabir, "Pretty good! Just finished work.", 140),
            (kabir, "Are we meeting tomorrow?", 120)
        ]
    )

    add_messages(
        direct_chat(demo, ananya),
        [
            (ananya, "Any plans for the weekend?", 210),
            (demo, "Let's catch up over coffee.", 190),
            (ananya, "That sounds like a plan.", 180)
        ]
    )

    group = db.query(Conversation).filter_by(
        type="group",
        name="Arcfront Project Team",
        created_by=demo.id
    ).first()

    if not group:
        group = Conversation(
            type="group",
            name="Arcfront Project Team",
            avatar="purple",
            created_by=demo.id
        )

        db.add(group)
        db.flush()

        for person in [demo, aarav, riya, kabir]:
            db.add(ConversationMember(
                conversation_id=group.id,
                user_id=person.id,
                role="admin" if person.id == demo.id else "member"
            ))

        db.flush()

    add_messages(
        group,
        [
            (demo, "Welcome everyone! This is our project group.", 100),
            (aarav, "Excited to work on this!", 80),
            (kabir, "The backend is looking good.", 45),
            (demo, "Let's focus on the user experience now.", 25),
            (riya, "The new design looks great!", 15)
        ],
        unread=1
    )

    db.commit()

    print("[OK] Sample users created")
    print("[OK] Contacts created")
    print("[OK] Direct conversations created")
    print("[OK] Group conversation created")
    print("[OK] Messages and receipts created")
    print("\nDemo username: demo")
    print("Mock OTP: 123456")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
