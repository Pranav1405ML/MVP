from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import init_db
from .routers import assistant, auth, calls, family, memories, reminders, system, voice, ws


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Call Family More API",
        description="Multilingual, voice-first family connection platform backend.",
        version="0.6.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router)
    app.include_router(calls.router)
    app.include_router(system.router)
    app.include_router(family.router)
    app.include_router(reminders.router)
    app.include_router(memories.router)
    app.include_router(voice.router)
    app.include_router(assistant.router)
    app.include_router(ws.router)

    return app


app = create_app()
