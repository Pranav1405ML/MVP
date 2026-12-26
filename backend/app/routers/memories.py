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
from ..models import MemoryEntry, MemoryEntryCreate, MemoryMediaItem, UserProfile
from ..services.assistant import summarize_memory_with_consent
from .family import row_to_member

router = APIRouter(prefix="/api/memories", tags=["memories"])

MAX_MEDIA_FILES = 6
MAX_MEDIA_BYTES = 15 * 1024 * 1024  # 15 MB per file
ALLOWED_MEDIA_TYPES = {
    "image/jpeg": ("image", ".jpg"),
    "image/png": ("image", ".png"),
    "image/webp": ("image", ".webp"),
    "image/gif": ("image", ".gif"),
    "video/mp4": ("video", ".mp4"),
    "video/webm": ("video", ".webm"),
    "video/quicktime": ("video", ".mov"),
    "audio/mpeg": ("audio", ".mp3"),
    "audio/wav": ("audio", ".wav"),
    "audio/x-wav": ("audio", ".wav"),
    "audio/webm": ("audio", ".webm"),
    "audio/ogg": ("audio", ".ogg"),
    "audio/mp4": ("audio", ".m4a"),
}


def _media_dir(settings: Settings) -> Path:
    path = Path(settings.database_path).resolve().parent / "memory_media"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _row_to_memory(row) -> MemoryEntry:
    keys = row.keys() if hasattr(row, "keys") else ()
    raw_media = row["media_json"] if "media_json" in keys else "[]"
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
        mood=row["mood"],
        tags=json.loads(row["tags_json"] or "[]"),
        media=[MemoryMediaItem(**m) for m in json.loads(raw_media or "[]")],
        caller_consent=bool(row["caller_consent"]),
        callee_consent=bool(row["callee_consent"]),
        created_at=row["created_at"],
    )


@router.post("/media", response_model=List[MemoryMediaItem], status_code=201)
async def upload_memory_media(
    files: List[UploadFile] = File(...),
    _current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> List[MemoryMediaItem]:
    if not files:
        raise HTTPException(status_code=400, detail="Please select at least one file.")
    if len(files) > MAX_MEDIA_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"You can upload up to {MAX_MEDIA_FILES} media files at a time.",
        )

    storage = _media_dir(settings)
    saved: List[MemoryMediaItem] = []
    for upload in files:
        content_type = (upload.content_type or "").split(";")[0].strip().lower()
        if content_type not in ALLOWED_MEDIA_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type: {content_type or 'unknown'}. Use JPG, PNG, WebP, GIF, MP4, WebM, MOV, MP3, WAV, OGG, or M4A.",
            )
        media_type, default_ext = ALLOWED_MEDIA_TYPES[content_type]
        raw = await upload.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(raw) > MAX_MEDIA_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"File '{upload.filename or 'upload'}' exceeds the 15 MB limit.",
            )

        media_id = new_id("med")
        safe_name = f"{media_id}{default_ext}"
        dest = (storage / safe_name).resolve()
        if dest.parent != storage:
            raise HTTPException(status_code=400, detail="Invalid file path.")
        dest.write_bytes(raw)

        original_name = Path(upload.filename or safe_name).name[:120]
        saved.append(
            MemoryMediaItem(
                id=media_id,
                filename=original_name,
                url=f"/api/memories/media/{safe_name}",
                content_type=content_type,
                media_type=media_type,  # type: ignore[arg-type]
                size_bytes=len(raw),
            )
        )
    return saved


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


@router.get("", response_model=List[MemoryEntry])
def list_memories(
    member_id: Optional[str] = Query(default=None),
    current_user: UserProfile = Depends(get_current_user),
) -> List[MemoryEntry]:
    with get_connection() as conn:
        if member_id:
            rows = conn.execute(
                """
                SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship
                FROM memories mem
                JOIN family_members fam ON mem.member_id = fam.id
                WHERE mem.user_id = ? AND mem.member_id = ?
                ORDER BY mem.created_at DESC
                """,
                (current_user.id, member_id),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship
                FROM memories mem
                JOIN family_members fam ON mem.member_id = fam.id
                WHERE mem.user_id = ?
                ORDER BY mem.created_at DESC
                """,
                (current_user.id,),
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

    ai_summary: Optional[str] = None
    summary_mode = "none"
    tags = [t.strip() for t in payload.tags if t.strip()]

    if payload.generate_ai_summary:
        summary_result = await summarize_memory_with_consent(
            member=member_dict,
            notes=payload.notes,
            transcript=payload.call_transcript,
            caller_consent=payload.caller_consent,
            callee_consent=payload.callee_consent,
            settings=settings,
        )
        ai_summary = summary_result["summary"]
        summary_mode = summary_result["mode"]
        if not tags:
            tags = summary_result["suggested_tags"]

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
                id, user_id, member_id, title, notes, ai_summary, summary_mode, mood,
                tags_json, media_json, caller_consent, callee_consent, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                mem_id,
                current_user.id,
                payload.member_id,
                payload.title.strip(),
                payload.notes.strip(),
                ai_summary,
                summary_mode,
                payload.mood,
                json.dumps(tags),
                json.dumps(media_items),
                int(payload.caller_consent),
                int(payload.callee_consent),
                now,
            ),
        )
        row = conn.execute(
            """
            SELECT mem.*, fam.name AS member_name, fam.relationship AS member_relationship
            FROM memories mem
            JOIN family_members fam ON mem.member_id = fam.id
            WHERE mem.id = ? AND mem.user_id = ?
            """,
            (mem_id, current_user.id),
        ).fetchone()
        return _row_to_memory(row)


@router.delete("/{memory_id}")
def delete_memory(
    memory_id: str,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT media_json FROM memories WHERE id = ? AND user_id = ?",
            (memory_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Memory entry not found")
        conn.execute(
            "DELETE FROM memories WHERE id = ? AND user_id = ?",
            (memory_id, current_user.id),
        )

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
