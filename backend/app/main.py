import os

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app import models


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Signal Messenger API",
    description="Real-time messaging platform - educational Signal clone",
    version="1.0.0",
    lifespan=lifespan,
)


origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000"
).split(",")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "application": "Signal Messenger",
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/health")
def health():
    return {"status": "ok"}


from app.routers import auth

app.include_router(auth.router)


from app.routers import contacts, conversations

app.include_router(contacts.router)
app.include_router(conversations.router)


from app.routers import realtime

app.include_router(realtime.router)


from app.routers import attachments

app.include_router(attachments.router)
