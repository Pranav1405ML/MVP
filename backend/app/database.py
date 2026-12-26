from __future__ import annotations

import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from .config import get_settings


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def ensure_db_dir(db_path: str) -> None:
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_connection(db_path: str | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_settings().database_path
    ensure_db_dir(path)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path: str | None = None) -> None:
    with get_connection(db_path) as conn:
        existing_users = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
        ).fetchone()
        if existing_users is None:
            conn.executescript(
                """
                DROP TABLE IF EXISTS memories;
                DROP TABLE IF EXISTS reminders;
                DROP TABLE IF EXISTS family_members;
                DROP TABLE IF EXISTS user_settings;
                """
            )

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                phone TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                city TEXT NOT NULL DEFAULT '',
                preferred_language TEXT NOT NULL DEFAULT 'en-IN',
                senior_mode INTEGER NOT NULL DEFAULT 0,
                high_contrast INTEGER NOT NULL DEFAULT 0,
                voice_assisted_cues INTEGER NOT NULL DEFAULT 1,
                auto_play_translated_tts INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS family_members (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                name TEXT NOT NULL,
                relationship TEXT NOT NULL,
                preferred_language TEXT NOT NULL,
                location TEXT NOT NULL DEFAULT '',
                avatar_style TEXT NOT NULL DEFAULT 'warm-mom',
                interests_json TEXT NOT NULL DEFAULT '[]',
                notes TEXT NOT NULL DEFAULT '',
                check_in_frequency_days INTEGER NOT NULL DEFAULT 3,
                last_contact_at TEXT,
                last_contact_summary TEXT NOT NULL DEFAULT '',
                phone_hint TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reminders (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                member_id TEXT NOT NULL,
                title TEXT NOT NULL,
                friendly_message TEXT NOT NULL DEFAULT '',
                scheduled_for TEXT NOT NULL,
                cadence TEXT NOT NULL DEFAULT 'every_3_days',
                status TEXT NOT NULL DEFAULT 'upcoming',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (member_id) REFERENCES family_members(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS memories (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                member_id TEXT NOT NULL,
                title TEXT NOT NULL,
                notes TEXT NOT NULL,
                ai_summary TEXT,
                summary_mode TEXT NOT NULL DEFAULT 'none',
                mood TEXT NOT NULL DEFAULT 'warm',
                tags_json TEXT NOT NULL DEFAULT '[]',
                media_json TEXT NOT NULL DEFAULT '[]',
                caller_consent INTEGER NOT NULL DEFAULT 0,
                callee_consent INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (member_id) REFERENCES family_members(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS call_sessions (
                id TEXT PRIMARY KEY,
                room_id TEXT NOT NULL,
                member_id TEXT NOT NULL,
                caller_user_id TEXT NOT NULL,
                caller_name TEXT NOT NULL,
                caller_language TEXT NOT NULL,
                callee_user_id TEXT,
                callee_name TEXT NOT NULL,
                callee_language TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'ringing',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (caller_user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS call_turns (
                seq INTEGER PRIMARY KEY AUTOINCREMENT,
                call_id TEXT NOT NULL,
                sender_user_id TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                original_text TEXT NOT NULL,
                translated_text TEXT NOT NULL,
                source_language TEXT NOT NULL,
                target_language TEXT NOT NULL,
                audio_base64 TEXT,
                audio_mime_type TEXT,
                use_browser_speech_fallback INTEGER NOT NULL DEFAULT 1,
                mode TEXT NOT NULL DEFAULT 'demo',
                created_at TEXT NOT NULL,
                FOREIGN KEY (call_id) REFERENCES call_sessions(id) ON DELETE CASCADE
            );
            """
        )

        # Safe column migration if family_members already existed without email
        cols = [
            r["name"]
            for r in conn.execute("PRAGMA table_info(family_members)").fetchall()
        ]
        if "email" not in cols:
            conn.execute(
                "ALTER TABLE family_members ADD COLUMN email TEXT NOT NULL DEFAULT ''"
            )

        mem_cols = [
            r["name"]
            for r in conn.execute("PRAGMA table_info(memories)").fetchall()
        ]
        if "media_json" not in mem_cols:
            conn.execute(
                "ALTER TABLE memories ADD COLUMN media_json TEXT NOT NULL DEFAULT '[]'"
            )


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"
