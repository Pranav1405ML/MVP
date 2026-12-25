from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    Reminder,
    ReminderCreate,
    ReminderRescheduleRequest,
    ReminderUpdate,
    UserProfile,
)

router = APIRouter(prefix="/api/reminders", tags=["reminders"])

CADENCE_DAYS = {
    "daily": 1,
    "every_3_days": 3,
    "weekly": 7,
    "biweekly": 14,
    "monthly": 30,
}


def _row_to_reminder(row) -> Reminder:
    return Reminder(
        id=row["id"],
        user_id=row["user_id"],
        member_id=row["member_id"],
        title=row["title"],
        friendly_message=row["friendly_message"],
        scheduled_for=row["scheduled_for"],
        cadence=row["cadence"],
        status=row["status"],
        member_name=row["member_name"],
        member_relationship=row["member_relationship"],
        member_language=row["member_language"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _fetch_reminder(conn, reminder_id: str, user_id: str) -> Reminder:
    row = conn.execute(
        """
        SELECT r.*, m.name AS member_name, m.relationship AS member_relationship,
               m.preferred_language AS member_language
        FROM reminders r
        JOIN family_members m ON r.member_id = m.id
        WHERE r.id = ? AND r.user_id = ?
        """,
        (reminder_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return _row_to_reminder(row)


@router.get("", response_model=List[Reminder])
def list_reminders(
    current_user: UserProfile = Depends(get_current_user),
) -> List[Reminder]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT r.*, m.name AS member_name, m.relationship AS member_relationship,
                   m.preferred_language AS member_language
            FROM reminders r
            JOIN family_members m ON r.member_id = m.id
            WHERE r.user_id = ?
            ORDER BY
                CASE r.status WHEN 'upcoming' THEN 0 WHEN 'dismissed' THEN 1 ELSE 2 END,
                r.scheduled_for ASC
            """,
            (current_user.id,),
        ).fetchall()
        return [_row_to_reminder(r) for r in rows]


@router.post("", response_model=Reminder, status_code=201)
def create_reminder(
    payload: ReminderCreate,
    current_user: UserProfile = Depends(get_current_user),
) -> Reminder:
    with get_connection() as conn:
        member = conn.execute(
            "SELECT id, name FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if member is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        now = utc_now_iso()
        rem_id = new_id("rem")
        friendly = (
            payload.friendly_message.strip()
            or f"Call {member['name']}"
        )
        conn.execute(
            """
            INSERT INTO reminders (
                id, user_id, member_id, title, friendly_message, scheduled_for,
                cadence, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rem_id,
                current_user.id,
                payload.member_id,
                payload.title.strip(),
                friendly,
                payload.scheduled_for,
                payload.cadence,
                payload.status,
                now,
                now,
            ),
        )
        return _fetch_reminder(conn, rem_id, current_user.id)


@router.put("/{reminder_id}", response_model=Reminder)
def update_reminder(
    reminder_id: str,
    payload: ReminderUpdate,
    current_user: UserProfile = Depends(get_current_user),
) -> Reminder:
    with get_connection() as conn:
        current = _fetch_reminder(conn, reminder_id, current_user.id)
        merged = current.model_copy(update=payload.model_dump(exclude_unset=True))
        conn.execute(
            """
            UPDATE reminders
            SET title = ?, friendly_message = ?, scheduled_for = ?,
                cadence = ?, status = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                merged.title.strip(),
                merged.friendly_message.strip(),
                merged.scheduled_for,
                merged.cadence,
                merged.status,
                utc_now_iso(),
                reminder_id,
                current_user.id,
            ),
        )
        return _fetch_reminder(conn, reminder_id, current_user.id)


@router.post("/{reminder_id}/dismiss", response_model=Reminder)
def dismiss_reminder(
    reminder_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> Reminder:
    with get_connection() as conn:
        _fetch_reminder(conn, reminder_id, current_user.id)
        conn.execute(
            "UPDATE reminders SET status = 'dismissed', updated_at = ? WHERE id = ? AND user_id = ?",
            (utc_now_iso(), reminder_id, current_user.id),
        )
        return _fetch_reminder(conn, reminder_id, current_user.id)


@router.post("/{reminder_id}/reschedule", response_model=Reminder)
def reschedule_reminder(
    reminder_id: str,
    payload: ReminderRescheduleRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> Reminder:
    with get_connection() as conn:
        _fetch_reminder(conn, reminder_id, current_user.id)
        if payload.scheduled_for:
            new_time = payload.scheduled_for
        else:
            days = payload.days_offset or 1
            new_time = (
                (datetime.now(timezone.utc) + timedelta(days=days))
                .replace(microsecond=0)
                .isoformat()
            )
        conn.execute(
            """
            UPDATE reminders
            SET scheduled_for = ?, status = 'upcoming', updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (new_time, utc_now_iso(), reminder_id, current_user.id),
        )
        return _fetch_reminder(conn, reminder_id, current_user.id)


@router.post("/{reminder_id}/complete", response_model=Reminder)
def complete_reminder(
    reminder_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> Reminder:
    with get_connection() as conn:
        rem = _fetch_reminder(conn, reminder_id, current_user.id)
        now = utc_now_iso()
        if rem.cadence in CADENCE_DAYS:
            next_dt = (
                datetime.now(timezone.utc) + timedelta(days=CADENCE_DAYS[rem.cadence])
            ).replace(microsecond=0)
            conn.execute(
                """
                UPDATE reminders
                SET scheduled_for = ?, status = 'upcoming', updated_at = ?
                WHERE id = ? AND user_id = ?
                """,
                (next_dt.isoformat(), now, reminder_id, current_user.id),
            )
        else:
            conn.execute(
                "UPDATE reminders SET status = 'completed', updated_at = ? WHERE id = ? AND user_id = ?",
                (now, reminder_id, current_user.id),
            )
        return _fetch_reminder(conn, reminder_id, current_user.id)


@router.delete("/{reminder_id}")
def delete_reminder(
    reminder_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM reminders WHERE id = ? AND user_id = ?",
            (reminder_id, current_user.id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Reminder not found")
        return {"deleted": True, "id": reminder_id}
