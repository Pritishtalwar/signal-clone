# Signal Messenger — Full Stack Clone

A real-time messaging platform inspired by Signal Desktop,
built using Next.js, TypeScript, FastAPI, SQLite and WebSockets.

The project recreates Signal's core messaging workflows,
including direct conversations, group messaging, contact
management and a responsive messaging interface.

Built as an SDE Full Stack assignment for Arcfront.

## Features

### Authentication
- Username or phone number registration
- Mock OTP verification
- JWT-based authentication
- Persistent login sessions
- Server-side session revocation
- Editable user profiles and avatars

### Messaging
- Real-time direct and group messaging
- Persistent message history
- Sending, sent, delivered and read statuses
- Live typing indicators
- Online and last-seen indicators
- Unread message counts
- Conversation search and filters

### Group Management
- Create groups
- View group members
- Add and remove members
- Role-based admin authorization

### Additional Features
- Emoji reactions
- Quoted message replies
- Image previews and file attachments
- Authorized attachment downloads
- Light and dark themes
- Responsive desktop and mobile layouts
- Automatic WebSocket reconnection
- Keyboard-based message sending
- Seeded demo accounts and conversations

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | CSS, Tailwind CSS |
| Icons | Lucide React |
| Backend | Python, FastAPI |
| Database | SQLite |
| ORM | SQLAlchemy |
| Authentication | JWT |
| Validation | Pydantic |
| Real-time communication | WebSockets |
| Testing | FastAPI TestClient |

## System Architecture

```mermaid
flowchart TD
    A[Client A - Next.js] --> C[FastAPI Backend]
    B[Client B - Next.js] --> C
    A <-->|WebSocket| D[Connection Manager]
    B <-->|WebSocket| D
    C --> E[Authentication and Authorization]
    C --> F[Application Services]
    D --> F
    F --> G[SQLAlchemy ORM]
    G --> H[(SQLite Database)]
```

REST APIs handle authentication, profile management,
contacts, conversation history and group administration.

WebSockets handle live messages, typing indicators,
presence, reactions and message receipt updates.

Messages are persisted before being broadcast to clients.

## Database Design

The application uses a relational SQLite database.

| Table | Responsibility |
|---|---|
| users | Account information and profiles |
| sessions | Login session lifecycle |
| contacts | User contact relationships |
| conversations | Direct and group conversations |
| conversation_members | Membership and admin roles |
| messages | Message content and metadata |
| message_receipts | Per-recipient delivery and read status |
| message_reactions | User reactions to messages |
| message_attachments | Attachment metadata and binary content |

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ CONTACTS : saves
    USERS ||--o{ CONVERSATION_MEMBERS : joins
    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : contains
    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS ||--o{ MESSAGES : sends
    MESSAGES ||--o{ MESSAGE_RECEIPTS : tracks
    MESSAGES ||--o{ MESSAGE_REACTIONS : receives
    MESSAGES ||--o| MESSAGE_ATTACHMENTS : includes
    USERS ||--o{ MESSAGE_RECEIPTS : acknowledges
    USERS ||--o{ MESSAGE_REACTIONS : reacts
```

### Design Decisions

- Direct and group conversations share a common schema.
- A unique direct conversation key prevents duplicate chats.
- Composite uniqueness constraints prevent duplicate
  contacts, memberships, receipts and reactions.
- Foreign keys maintain relational integrity.
- Message receipts are stored separately for each recipient.
- SQLite WAL mode supports improved read/write concurrency.
- Attachments are stored as binary data in SQLite.
- Client-generated message IDs support duplicate detection.

## Project Structure

```text
signal-clone/
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── routers/
│   │   ├── services/
│   │   ├── websocket/
│   │   ├── database.py
│   │   ├── models.py
│   │   └── main.py
│   ├── seed.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── types/
│   ├── public/
│   └── package.json
└── README.md
```

## Local Installation

### Prerequisites

- Node.js 22 or compatible version
- Python 3.12 or compatible version
- npm
- Git

### Clone the Repository

```bash
git clone https://github.com/Pritishtalwar/signal-clone.git
cd signal-clone
```

### Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Generate a local JWT secret:

```bash
python -c "import secrets; from pathlib import Path; Path('.env').write_text('JWT_SECRET=' + secrets.token_hex(32) + '\n')"
```

Initialize sample data and start the API:

```bash
python seed.py
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Backend URL: http://localhost:8000

Swagger documentation: http://localhost:8000/docs

### Frontend Setup

Open another terminal from the project root.

```bash
cd frontend
npm ci
```

Create a `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000/ws
```

Start the frontend:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Demo Accounts

| Username | Display Name |
|---|---|
| demo | Alex Morgan |
| aarav | Aarav Sharma |
| riya | Riya Verma |
| kabir | Kabir Mehta |
| ananya | Ananya Singh |

Mock OTP for all demo accounts: `123456`

Use a normal browser window and an incognito window
to test messaging between two separate accounts.

## REST API Overview

### Authentication

| Method | Endpoint |
|---|---|
| POST | /auth/request-otp |
| POST | /auth/verify-otp |
| GET | /auth/me |
| PATCH | /auth/me |
| POST | /auth/logout |

### Contacts

| Method | Endpoint |
|---|---|
| GET | /contacts |
| GET | /contacts/search?q= |
| POST | /contacts/{contact_id} |
| DELETE | /contacts/{contact_id} |

### Conversations

| Method | Endpoint |
|---|---|
| GET | /conversations |
| POST | /conversations/direct |
| POST | /conversations/group |
| GET | /conversations/{id} |
| GET | /conversations/{id}/messages |
| POST | /conversations/{id}/members |
| DELETE | /conversations/{id}/members/{user_id} |

### Attachments

| Method | Endpoint |
|---|---|
| POST | /attachments/{conversation_id} |
| GET | /attachments/{message_id} |

Maximum attachment size: 8 MB.

## WebSocket API

Endpoint: `/ws`

The client authenticates by sending a JWT in its first
WebSocket message.

### Client Events

| Event | Purpose |
|---|---|
| auth | Authenticate the connection |
| message.send | Send a message |
| typing | Broadcast typing activity |
| receipt | Update delivery/read status |
| reaction | Add or remove a reaction |
| ping | Connection heartbeat |

### Server Events

| Event | Purpose |
|---|---|
| ready | Authentication completed |
| message.new | Receive a new message |
| message.updated | Receive receipt or reaction updates |
| typing | Receive typing activity |
| presence | Receive online/offline status |
| error | Report invalid operations |
| pong | Heartbeat response |

## Testing

Recommended end-to-end verification:

- Register and authenticate users.
- Exchange messages between two browser sessions.
- Verify delivery and read receipts.
- Verify typing indicators.
- Refresh and verify message persistence.
- Create groups and manage memberships.
- Test reactions and quoted replies.
- Upload and download attachments.
- Check unauthorized conversation access.
- Verify logout invalidates the session.
- Test dark mode and mobile layouts.

## Deployment Configuration

Backend environment variables:

| Variable | Purpose |
|---|---|
| JWT_SECRET | JWT signing secret |
| DATABASE_PATH | Persistent SQLite database location |
| CORS_ORIGINS | Allowed frontend origins |

Frontend environment variables:

| Variable | Purpose |
|---|---|
| NEXT_PUBLIC_API_URL | Backend HTTPS URL |
| NEXT_PUBLIC_WS_URL | Backend secure WebSocket URL |

The backend should run as a single worker because
WebSocket connection state is maintained in memory.

Persistent disk storage is required for SQLite data
to survive server restarts.

## Assumptions and Limitations

- Authentication uses a fixed demonstration OTP.
- Real end-to-end encryption is not implemented.
- Messages and attachments are stored without E2E encryption.
- The application is not intended for confidential communication.
- Browser localStorage holds the authentication token
  and theme preference.
- WebSocket presence is maintained in process memory.
- Attachments are limited to 8 MB.
- Voice calls, video calls, stories and linked devices
  are placeholders.
- Disappearing messages are not implemented.
- The interface is inspired by Signal and is not
  an official Signal application.

## Author

Pritish Talwar

Computer Science and Engineering

GitHub: https://github.com/Pritishtalwar


## Live Deployment

| Service | URL |
|---|---|
| Live Application | https://signal-clone-8eqr-livid.vercel.app/ |
| Backend API | https://signal-clone-backend-5j39.onrender.com |
| Swagger Documentation | https://signal-clone-backend-5j39.onrender.com/docs |

### Demo Credentials

- Username: demo
- OTP: 123456
- Second demo account: aarav

### Hosting

- Frontend: Vercel
- Backend: Render
- Database: SQLite

The backend uses Render's free hosting tier.
Cold starts may cause initial request delays.
SQLite data may reset after instance restarts or redeployments.

