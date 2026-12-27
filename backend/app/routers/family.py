from __future__ import annotations

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..auth import get_current_user
from ..database import get_connection, new_id, utc_now_iso
from ..models import FamilyMember, FamilyMemberCreate, FamilyMemberUpdate, UserProfile
from ..services.checkins import compute_days_since
from .reminders import reset_member_recurring_reminders

router = APIRouter(prefix="/api/family", tags=["family"])


def row_to_member(row) -> FamilyMember:
    keys = row.keys() if hasattr(row, "keys") else ()
    days_since = compute_days_since(row["last_contact_at"], row["created_at"])
    freq = int(row["check_in_frequency_days"] or 3)
    return FamilyMember(
        id=row["id"],
        user_id=row["user_id"],
        name=row["name"],
        relationship=row["relationship"],
        preferred_language=row["preferred_language"],
        location=row["location"],
        avatar_style=row["avatar_style"],
        interests=json.loads(row["interests_json"] or "[]"),
        notes=row["notes"],
        check_in_frequency_days=freq,
        last_contact_at=row["last_contact_at"],
        last_contact_summary=row["last_contact_summary"],
        last_checkin_email_at=row["last_checkin_email_at"]
        if "last_checkin_email_at" in keys
        else None,
        days_since_contact=days_since,
        checkin_due=days_since >= freq,
        phone_hint=row["phone_hint"],
        email=row["email"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=List[FamilyMember])
def list_family_members(
    current_user: UserProfile = Depends(get_current_user),
) -> List[FamilyMember]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM family_members WHERE user_id = ? ORDER BY created_at ASC",
            (current_user.id,),
        ).fetchall()
        return [row_to_member(r) for r in rows]


@router.get("/{member_id}", response_model=FamilyMember)
def get_family_member(
    member_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> FamilyMember:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        return row_to_member(row)


@router.post("", response_model=FamilyMember, status_code=201)
def create_family_member(
    payload: FamilyMemberCreate,
    current_user: UserProfile = Depends(get_current_user),
) -> FamilyMember:
    now = utc_now_iso()
    member_id = new_id("mem")
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO family_members (
                id, user_id, name, relationship, preferred_language, location,
                avatar_style, interests_json, notes, check_in_frequency_days,
                last_contact_at, last_contact_summary, phone_hint, email, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                member_id,
                current_user.id,
                payload.name.strip(),
                payload.relationship.strip(),
                payload.preferred_language,
                payload.location.strip(),
                payload.avatar_style,
                json.dumps([i.strip() for i in payload.interests if i.strip()]),
                payload.notes.strip(),
                payload.check_in_frequency_days,
                payload.last_contact_at,
                payload.last_contact_summary.strip(),
                payload.phone_hint.strip(),
                payload.email.strip().lower(),
                now,
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        return row_to_member(row)


@router.put("/{member_id}", response_model=FamilyMember)
def update_family_member(
    member_id: str,
    payload: FamilyMemberUpdate,
    current_user: UserProfile = Depends(get_current_user),
) -> FamilyMember:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        current = row_to_member(row)
        updates = payload.model_dump(exclude_unset=True)
        merged = current.model_copy(update=updates)
        conn.execute(
            """
            UPDATE family_members
            SET name = ?, relationship = ?, preferred_language = ?, location = ?,
                avatar_style = ?, interests_json = ?, notes = ?,
                check_in_frequency_days = ?, last_contact_at = ?,
                last_contact_summary = ?, phone_hint = ?, email = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                merged.name.strip(),
                merged.relationship.strip(),
                merged.preferred_language,
                merged.location.strip(),
                merged.avatar_style,
                json.dumps([i.strip() for i in merged.interests if i.strip()]),
                merged.notes.strip(),
                merged.check_in_frequency_days,
                merged.last_contact_at,
                merged.last_contact_summary.strip(),
                merged.phone_hint.strip(),
                merged.email.strip().lower(),
                utc_now_iso(),
                member_id,
                current_user.id,
            ),
        )
        updated = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        return row_to_member(updated)


class TouchCallRequest(BaseModel):
    summary: str = ""


@router.post("/{member_id}/touch", response_model=FamilyMember)
def touch_last_contact(
    member_id: str,
    payload: TouchCallRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> FamilyMember:
    now = utc_now_iso()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        summary = payload.summary.strip() or row["last_contact_summary"]
        conn.execute(
            """
            UPDATE family_members
            SET last_contact_at = ?, last_contact_summary = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (now, summary, now, member_id, current_user.id),
        )
        reset_member_recurring_reminders(conn, current_user.id, member_id)
        updated = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        ).fetchone()
        return row_to_member(updated)


@router.delete("/{member_id}")
def delete_family_member(
    member_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM family_members WHERE id = ? AND user_id = ?",
            (member_id, current_user.id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Family member not found")
        return {"deleted": True, "id": member_id}
