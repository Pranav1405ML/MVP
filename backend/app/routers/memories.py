from __future__ import annotations

import json
import mimetypes
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    MemoryEntry,
    MemoryEntryCreate,
    MemoryLatestResponse,
    MemoryListenResponse,
    MemoryMediaItem,
    MemoryReaction,
    MemoryReactionRequest,
    MemoryType,
    UserProfile,
)
from ..services.assistant import summarize_memory_with_consent
from ..services.email import send_shared_memory_email
from ..services.matching import find_matching_user
from ..services.media import media_storage_dir, save_uploaded_files
from ..services.sarvam import synthesize_speech, translate_text
from .family import row_to_member

router = APIRouter(prefix="/api/memories", tags=["memories"])


def _media_dir(settings: Settings) -> Path:
    return media_storage_dir(settings)


def _row_to_memory(row) -> MemoryEntry:
    keys = row.keys() if hasattr(row, "keys") else ()
    raw_media = row["media_json"] if "media_json" in keys else "[]"
    raw_struct = row["structured_data_json"] if "structured_data_json" in keys else "{}"
    raw_reactions = row["reactions_json"] if "reactions_json" in keys else "[]"
    return MemoryEntry(
        id=row["id"],
        user_id=row["user_id"],
        member_id=row["member_id"],
        member_name=row["member_name"],
        member_relationship=row["member_relationship"],
        title=row["title"],
        notes=row["notes"],
        ai_summary=row["ai_summary"],
        summary_mode=row["summary_mode"],
        memory_type=(row["memory_type"] if "memory_type" in keys else "general") or "general",
        structured_data=json.loads(raw_struct or "{}"),
        mood=row["mood"],
        tags=json.loads(row["tags_json"] or "[]"),
        media=[MemoryMediaItem(**m) for m in json.loads(raw_media or "[]")],
        shared_user_id=row["shared_user_id"] if "shared_user_id" in keys else None,
        shared_by_name=row["shared_by_name"] if "shared_by_name" in keys else None,
        shared_with_name=row["shared_with_name"] if "shared_with_name" in keys else None,
        reactions=[MemoryReaction(**r) for r in json.loads(raw_reactions or "[]")],
        caller_consent=bool(row["caller_consent"]),
        callee_consent=bool(row["callee_consent"]),
        created_at=row["created_at"],
    )


def _fetch_memory_for_participant(conn, memory_id: str, user_id: str):
    row = conn.execute(
        """
        SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship,
               owner.name AS shared_by_name, recipient.name AS shared_with_name
        FROM memories mem
        JOIN family_members fam ON mem.member_id = fam.id
        JOIN users owner ON mem.user_id = owner.id
        LEFT JOIN users recipient ON mem.shared_user_id = recipient.id
        WHERE mem.id = ? AND (mem.user_id = ? OR mem.shared_user_id = ?)
        """,
        (memory_id, user_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Memory entry not found")
    return row


@router.post("/media", response_model=List[MemoryMediaItem], status_code=201)
async def upload_memory_media(
    files: List[UploadFile] = File(...),
    _current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> List[MemoryMediaItem]:
    return await save_uploaded_files(files, settings)


@router.get("/media/{stored_name}")
def get_memory_media(
    stored_name: str,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    if Path(stored_name).name != stored_name:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    storage = _media_dir(settings)
    target = (storage / stored_name).resolve()
    if target.parent != storage or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")
    media_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return FileResponse(target, media_type=media_type)


@router.get("/latest", response_model=MemoryLatestResponse)
def get_latest_member_memory(
    member_id: str = Query(...),
    current_user: UserProfile = Depends(get_current_user),
) -> MemoryLatestResponse:
    """Return latest consented memory for Memory-to-Call Loop."""
    with get_connection() as conn:
        member_row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        matched_user = (
            find_matching_user(conn, current_user.id, member_row)
            if member_row is not None
            else None
        )
        matched_id = matched_user["id"] if matched_user else "__none__"

        rows = conn.execute(
            """
            SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship,
                   owner.name AS shared_by_name, recipient.name AS shared_with_name
            FROM memories mem
            JOIN family_members fam ON mem.member_id = fam.id
            JOIN users owner ON mem.user_id = owner.id
            LEFT JOIN users recipient ON mem.shared_user_id = recipient.id
            WHERE (mem.user_id = ? AND mem.member_id = ?)
               OR (mem.user_id = ? AND mem.shared_user_id = ?)
            ORDER BY mem.created_at DESC
            LIMIT 10
            """,
            (current_user.id, member_id, matched_id, current_user.id),
        ).fetchall()

        entries = [_row_to_memory(r) for r in rows]
        latest = entries[0] if entries else None
        throwback = entries[-1] if len(entries) > 1 else None
        return MemoryLatestResponse(latest=latest, throwback=throwback)


@router.get("", response_model=List[MemoryEntry])
def list_memories(
    member_id: Optional[str] = Query(default=None),
    memory_type: Optional[MemoryType] = Query(default=None),
    current_user: UserProfile = Depends(get_current_user),
) -> List[MemoryEntry]:
    with get_connection() as conn:
        clauses = ["(mem.user_id = ? OR mem.shared_user_id = ?)"]
        params: list = [current_user.id, current_user.id]
        if member_id:
            clauses.append("mem.member_id = ?")
            params.append(member_id)
        if memory_type:
            clauses.append("mem.memory_type = ?")
            params.append(memory_type)

        where_sql = " AND ".join(clauses)
        rows = conn.execute(
            f"""
            SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship,
                   owner.name AS shared_by_name, recipient.name AS shared_with_name
            FROM memories mem
            JOIN family_members fam ON mem.member_id = fam.id
            JOIN users owner ON mem.user_id = owner.id
            LEFT JOIN users recipient ON mem.shared_user_id = recipient.id
            WHERE {where_sql}
            ORDER BY mem.created_at DESC
            """,
            params,
        ).fetchall()
        return [_row_to_memory(r) for r in rows]


@router.post("", response_model=MemoryEntry, status_code=201)
async def create_memory(
    payload: MemoryEntryCreate,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> MemoryEntry:
    if not (payload.caller_consent and payload.callee_consent):
        raise HTTPException(
            status_code=400,
            detail="Explicit consent from both participants is required to save a family memory.",
        )

    with get_connection() as conn:
        member_row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if member_row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        member_dict = row_to_member(member_row).model_dump()
        matched_user = find_matching_user(conn, current_user.id, member_row)
        shared_user_id = matched_user["id"] if matched_user else None

    ai_summary: Optional[str] = None
    summary_mode = "none"
    tags = [t.strip() for t in payload.tags if t.strip()]
    structured_data = dict(payload.structured_data or {})

    if payload.generate_ai_summary:
        summary_result = await summarize_memory_with_consent(
            member=member_dict,
            notes=payload.notes,
            transcript=payload.call_transcript,
            caller_consent=payload.caller_consent,
            callee_consent=payload.callee_consent,
            settings=settings,
            memory_type=payload.memory_type,
        )
        ai_summary = summary_result["summary"]
        summary_mode = summary_result["mode"]
        if not tags:
            tags = summary_result["suggested_tags"]
        if not structured_data and summary_result.get("structured_data"):
            structured_data = summary_result["structured_data"]

    media_items = [
        m.model_dump()
        for m in payload.media
        if m.url.startswith("/api/memories/media/") and ".." not in m.url
    ]

    mem_id = new_id("mry")
    now = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO memories (
                id, user_id, member_id, title, notes, ai_summary, summary_mode,
                memory_type, structured_data_json, mood, tags_json, media_json,
                shared_user_id, reactions_json, caller_consent, callee_consent, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)
            """,
            (
                mem_id,
                current_user.id,
                payload.member_id,
                payload.title.strip(),
                payload.notes.strip(),
                ai_summary,
                summary_mode,
                payload.memory_type,
                json.dumps(structured_data),
                payload.mood,
                json.dumps(tags),
                json.dumps(media_items),
                shared_user_id,
                int(payload.caller_consent),
                int(payload.callee_consent),
                now,
            ),
        )
        row = _fetch_memory_for_participant(conn, mem_id, current_user.id)
        entry = _row_to_memory(row)

    if matched_user and matched_user.get("email") and matched_user.get("email_notifications", 1):
        send_shared_memory_email(
            to_email=matched_user["email"],
            recipient_name=matched_user["name"],
            sender_name=current_user.name,
            memory_title=entry.title,
            summary_or_notes=entry.ai_summary or entry.notes,
            settings=settings,
        )
    return entry


@router.post("/{memory_id}/media", response_model=MemoryEntry)
def attach_media_to_memory(
    memory_id: str,
    media_items: List[MemoryMediaItem],
    current_user: UserProfile = Depends(get_current_user),
) -> MemoryEntry:
    """Allow either participant in a shared memory to add photos, videos, or voice notes."""
    with get_connection() as conn:
        row = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        existing = json.loads(row["media_json"] or "[]")
        valid_new = [
            m.model_dump()
            for m in media_items
            if m.url.startswith("/api/memories/media/") and ".." not in m.url
        ]
        combined = (existing + valid_new)[:12]
        conn.execute(
            "UPDATE memories SET media_json = ? WHERE id = ?",
            (json.dumps(combined), memory_id),
        )
        updated = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        return _row_to_memory(updated)


@router.post("/{memory_id}/react", response_model=MemoryEntry)
def toggle_memory_reaction(
    memory_id: str,
    payload: MemoryReactionRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> MemoryEntry:
    with get_connection() as conn:
        row = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        reactions = json.loads(row["reactions_json"] or "[]")
        emoji = payload.emoji.strip()
        already = any(
            r.get("user_id") == current_user.id and r.get("emoji") == emoji
            for r in reactions
        )
        if already:
            reactions = [
                r
                for r in reactions
                if not (r.get("user_id") == current_user.id and r.get("emoji") == emoji)
            ]
        else:
            reactions.append(
                {
                    "user_id": current_user.id,
                    "user_name": current_user.name,
                    "emoji": emoji,
                }
            )
        conn.execute(
            "UPDATE memories SET reactions_json = ? WHERE id = ?",
            (json.dumps(reactions), memory_id),
        )
        updated = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        return _row_to_memory(updated)


@router.post("/{memory_id}/listen", response_model=MemoryListenResponse)
async def listen_to_memory(
    memory_id: str,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> MemoryListenResponse:
    """Senior Listen-to-Memory-Book: translates if needed & synthesizes Sarvam TTS in user's language."""
    with get_connection() as conn:
        row = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        entry = _row_to_memory(row)

    source_text = entry.ai_summary or entry.notes
    full_text = f"{entry.title}. {source_text}"
    target_lang = current_user.preferred_language

    # Translate to listener's preferred language when Sarvam key is live
    if settings.has_sarvam_key and target_lang != "en-IN":
        tr = await translate_text(full_text, "en-IN", target_lang, settings)
        spoken_text = tr["translated_text"]
    else:
        spoken_text = full_text

    tts = await synthesize_speech(spoken_text, target_lang, settings)
    return MemoryListenResponse(
        text_spoken=spoken_text,
        language=target_lang,
        audio_base64=tts["audio_base64"],
        audio_mime_type=tts["audio_mime_type"],
        use_browser_speech_fallback=tts["use_browser_speech_fallback"],
        mode=tts["mode"],
    )


@router.delete("/{memory_id}")
def delete_memory(
    memory_id: str,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    with get_connection() as conn:
        row = _fetch_memory_for_participant(conn, memory_id, current_user.id)
        conn.execute("DELETE FROM memories WHERE id = ?", (memory_id,))

    storage = _media_dir(settings)
    for item in json.loads(row["media_json"] or "[]"):
        name = Path(item.get("url", "")).name
        if name:
            target = (storage / name).resolve()
            if target.parent == storage and target.is_file():
                try:
                    target.unlink()
                except OSError:
                    pass
    return {"deleted": True, "id": memory_id}
