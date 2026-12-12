import asyncio
from dataclasses import dataclass, field

from fastapi import WebSocket, HTTPException

from app.database import SessionLocal
from app.core.security import resolve_session


@dataclass(eq=False)
class Connection:
    user_id: int
    socket: WebSocket
    token: str
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class ConnectionManager:

    def __init__(self):
        self.connections = {}

    def connect(self, user_id, socket, token):
        connection = Connection(user_id, socket, token)

        self.connections.setdefault(
            user_id, set()
        ).add(connection)

        return connection

    def disconnect(self, connection):
        connections = self.connections.get(
            connection.user_id
        )

        if connections:
            connections.discard(connection)

            if not connections:
                self.connections.pop(
                    connection.user_id, None
                )

    def is_online(self, user_id):
        return bool(self.connections.get(user_id))

    async def send(self, connection, data):
        async with connection.lock:
            try:
                with SessionLocal() as db:
                    resolve_session(connection.token, db)

                await asyncio.wait_for(
                    connection.socket.send_json(data),
                    timeout=5
                )

                return True

            except HTTPException:
                try:
                    await connection.socket.close(code=4401)
                except Exception:
                    pass

                return False

            except Exception:
                return False

    async def broadcast(self, user_ids, data):
        targets = [
            connection
            for user_id in set(user_ids)
            for connection in list(
                self.connections.get(user_id, set())
            )
        ]

        if targets:
            await asyncio.gather(
                *(self.send(c, data) for c in targets),
                return_exceptions=True
            )


manager = ConnectionManager()
