from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import MemoryEntry, MemoryEntryCreate, UserProfile
from ..services.assistant import summarize_memory_with_consent
from .family import row_to_member

router = APIRouter(prefix="/api/memories", tags=["memories"])


def _row_to_memory(row) -> MemoryEntry:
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
        caller_consent=bool(row["caller_consent"]),
        callee_consent=bool(row["callee_consent"]),
        created_at=row["created_at"],
    )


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

    mem_id = new_id("mry")
    now = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO memories (
                id, user_id, member_id, title, notes, ai_summary, summary_mode, mood,
                tags_json, caller_consent, callee_consent, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM memories WHERE id = ? AND user_id = ?",
            (memory_id, current_user.id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Memory entry not found")
        return {"deleted": True, "id": memory_id}
