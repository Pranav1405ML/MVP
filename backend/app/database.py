from __future__ import annotations

import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Sequence

from .config import get_settings


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def ensure_db_dir(db_path: str) -> None:
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)


def translate_qmarks_to_postgres(sql: str) -> str:
    """Convert SQLite '?' placeholders to psycopg '%s' while ignoring single-quoted strings."""
    out: list[str] = []
    in_quote = False
    i = 0
    while i < len(sql):
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_quote and i + 1 < len(sql) and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_quote = not in_quote
        elif ch == "?" and not in_quote:
            out.append("%s")
        elif ch == "%" and not in_quote:
            out.append("%%")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _normalize_postgres_url(url: str) -> str:
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://") :]
    if (
        "sslmode=" not in cleaned
        and "localhost" not in cleaned
        and "127.0.0.1" not in cleaned
    ):
        sep = "&" if "?" in cleaned else "?"
        cleaned = f"{cleaned}{sep}sslmode=require"
    return cleaned


class _PgConnectionWrapper:
    """Minimal sqlite3-compatible wrapper around a psycopg PostgreSQL connection."""

    def __init__(self, raw_conn: Any) -> None:
        self._conn = raw_conn
        self.is_postgres = True

    def execute(self, sql: str, params: Sequence[Any] = ()) -> Any:
        pg_sql = translate_qmarks_to_postgres(sql)
        if params:
            return self._conn.execute(pg_sql, tuple(params))
        return self._conn.execute(pg_sql)

    def executescript(self, script: str) -> None:
        for stmt in script.split(";"):
            cleaned = stmt.strip()
            if cleaned:
                self._conn.execute(cleaned)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


@contextmanager
def get_connection(db_path: str | None = None) -> Iterator[Any]:
    settings = get_settings()
    if db_path is None and settings.has_postgres:
        import psycopg
        from psycopg.rows import dict_row

        raw_conn = psycopg.connect(
            _normalize_postgres_url(settings.database_url),
            row_factory=dict_row,
            prepare_threshold=None,
        )
        conn = _PgConnectionWrapper(raw_conn)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
        return

    path = db_path or settings.database_path
    ensure_db_dir(path)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_columns(conn: Any, table: str, columns: list[tuple[str, str]]) -> None:
    if getattr(conn, "is_postgres", False):
        rows = conn.execute(
            """
            SELECT column_name AS name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = ?
            """,
            (table,),
        ).fetchall()
        existing = {r["name"] for r in rows}
    else:
        existing = {
            r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()
        }

    for col_name, col_def in columns:
        if col_name not in existing:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")


SCHEMA_TABLES_SQL = """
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
    show_festival_reminders INTEGER NOT NULL DEFAULT 1,
    email_notifications INTEGER NOT NULL DEFAULT 1,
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
    last_checkin_email_at TEXT,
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
    memory_type TEXT NOT NULL DEFAULT 'general',
    structured_data_json TEXT NOT NULL DEFAULT '{}',
    mood TEXT NOT NULL DEFAULT 'warm',
    tags_json TEXT NOT NULL DEFAULT '[]',
    media_json TEXT NOT NULL DEFAULT '[]',
    shared_user_id TEXT,
    reactions_json TEXT NOT NULL DEFAULT '[]',
    caller_consent INTEGER NOT NULL DEFAULT 0,
    callee_consent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES family_members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS family_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    member_id TEXT,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'custom',
    recurring_yearly INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS voice_postcards (
    id TEXT PRIMARY KEY,
    sender_user_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    recipient_user_id TEXT,
    member_id TEXT NOT NULL,
    reminder_id TEXT,
    original_text TEXT NOT NULL,
    translated_text TEXT NOT NULL,
    source_language TEXT NOT NULL,
    target_language TEXT NOT NULL,
    audio_base64 TEXT,
    audio_mime_type TEXT,
    use_browser_speech_fallback INTEGER NOT NULL DEFAULT 1,
    mode TEXT NOT NULL DEFAULT 'demo',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE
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
    caller_listen_mode TEXT NOT NULL DEFAULT 'translated',
    callee_listen_mode TEXT NOT NULL DEFAULT 'translated',
    status TEXT NOT NULL DEFAULT 'ringing',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (caller_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS call_turns (
    seq {SEQ_COLUMN},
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
    attachments_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY (call_id) REFERENCES call_sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assistant_threads (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    focus_member_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assistant_messages (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    referenced_members_json TEXT NOT NULL DEFAULT '[]',
    suggested_actions_json TEXT NOT NULL DEFAULT '[]',
    created_reminders_json TEXT NOT NULL DEFAULT '[]',
    mode TEXT NOT NULL DEFAULT 'demo',
    provider TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (thread_id) REFERENCES assistant_threads(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    game_type TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    host_user_id TEXT NOT NULL,
    host_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    rounds_total INTEGER NOT NULL DEFAULT 3,
    current_round INTEGER NOT NULL DEFAULT 0,
    state_json TEXT NOT NULL DEFAULT '{}',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_players (
    game_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en-IN',
    score INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (game_id, user_id),
    FOREIGN KEY (game_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_invites (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    inviter_user_id TEXT NOT NULL,
    inviter_name TEXT NOT NULL,
    invitee_user_id TEXT NOT NULL,
    invitee_name TEXT NOT NULL,
    game_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (game_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (inviter_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (invitee_user_id) REFERENCES users(id) ON DELETE CASCADE
);
"""


def build_schema_sql(postgres: bool = False) -> str:
    seq_col = "BIGSERIAL PRIMARY KEY" if postgres else "INTEGER PRIMARY KEY AUTOINCREMENT"
    return SCHEMA_TABLES_SQL.replace("{SEQ_COLUMN}", seq_col)


def init_db(db_path: str | None = None) -> None:
    with get_connection(db_path) as conn:
        is_pg = getattr(conn, "is_postgres", False)
        if not is_pg:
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

        conn.executescript(build_schema_sql(postgres=is_pg))

        # Safe incremental migrations for existing databases
        _ensure_columns(
            conn,
            "users",
            [
                ("show_festival_reminders", "INTEGER NOT NULL DEFAULT 1"),
                ("email_notifications", "INTEGER NOT NULL DEFAULT 1"),
            ],
        )
        _ensure_columns(
            conn,
            "family_members",
            [
                ("email", "TEXT NOT NULL DEFAULT ''"),
                ("last_checkin_email_at", "TEXT"),
            ],
        )
        _ensure_columns(
            conn,
            "memories",
            [
                ("media_json", "TEXT NOT NULL DEFAULT '[]'"),
                ("memory_type", "TEXT NOT NULL DEFAULT 'general'"),
                ("structured_data_json", "TEXT NOT NULL DEFAULT '{}'"),
                ("shared_user_id", "TEXT"),
                ("reactions_json", "TEXT NOT NULL DEFAULT '[]'"),
            ],
        )
        _ensure_columns(
            conn,
            "call_sessions",
            [
                ("caller_listen_mode", "TEXT NOT NULL DEFAULT 'translated'"),
                ("callee_listen_mode", "TEXT NOT NULL DEFAULT 'translated'"),
            ],
        )
        _ensure_columns(
            conn,
            "call_turns",
            [("attachments_json", "TEXT NOT NULL DEFAULT '[]'")],
        )
        _ensure_columns(
            conn,
            "assistant_messages",
            [("created_reminders_json", "TEXT NOT NULL DEFAULT '[]'")],
        )


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"
