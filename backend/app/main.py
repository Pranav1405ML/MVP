from __future__ import annotations

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import detect_lan_ip, get_settings
from .database import init_db
from .routers import (
    assistant,
    auth,
    calls,
    family,
    games,
    memories,
    postcards,
    reminders,
    system,
    voice,
    ws,
)
from .services.checkins import run_all_users_checkins

logger = logging.getLogger(__name__)


async def _checkin_scheduler_loop() -> None:
    await asyncio.sleep(15)
    while True:
        try:
            settings = get_settings()
            await run_all_users_checkins(settings)
        except Exception as exc:
            logger.warning("Background check-in sweep failed: %s", exc)
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    settings = get_settings()
    lan_ip = detect_lan_ip()
    print("\n" + "=" * 52, flush=True)
    print("  Famili Backend Ready", flush=True)
    print("  Laptop URL : http://localhost:3000", flush=True)
    if lan_ip:
        print(f"  Mobile URL : http://{lan_ip}:3000", flush=True)
        print(f"  Backend API: http://{lan_ip}:{settings.backend_port}", flush=True)
    else:
        print(f"  Backend API: http://localhost:{settings.backend_port}", flush=True)
    print("=" * 52 + "\n", flush=True)

    task = asyncio.create_task(_checkin_scheduler_loop())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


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
        allow_origin_regex=settings.cors_origin_regex or None,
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
    app.include_router(postcards.router)
    app.include_router(voice.router)
    app.include_router(assistant.router)
    app.include_router(games.router)
    app.include_router(ws.router)

    return app


app = create_app()
