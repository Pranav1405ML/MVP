from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    CalendarItem,
    CalendarResponse,
    CheckInRunResult,
    EmailSendResult,
    FamilyEvent,
    FamilyEventCreate,
    Reminder,
    ReminderCreate,
    ReminderRescheduleRequest,
    ReminderUpdate,
    UserProfile,
)
from ..services.checkins import run_checkins_for_user, sync_overdue_checkin_reminders
from ..services.email import send_reminder_email

router = APIRouter(prefix="/api/reminders", tags=["reminders"])

CADENCE_DAYS = {
    "daily": 1,
    "every_3_days": 3,
    "weekly": 7,
    "biweekly": 14,
    "monthly": 30,
}

# Opt-in Indian cultural & family festival dates (MM-DD)
INDIAN_FESTIVALS: list[tuple[str, str, str]] = [
    ("01-14", "Makar Sankranti / Pongal", "Harvest festival — call home for warm wishes"),
    ("01-26", "Republic Day", "Holiday — great day for an unhurried family catch-up"),
    ("03-04", "Holi", "Festival of colors — share wishes with family"),
    ("03-20", "Eid al-Fitr (approx.)", "Festive wishes & family check-in"),
    ("08-28", "Raksha Bandhan", "Celebrate sibling bonds with a call"),
    ("09-14", "Ganesh Chaturthi / Onam", "Festive family greetings"),
    ("10-20", "Dussehra", "Festive wishes for elders & family"),
    ("11-08", "Diwali", "Festival of lights — call everyone home!"),
    ("12-25", "Christmas", "Holiday family check-in"),
]


def reset_member_recurring_reminders(conn, user_id: str, member_id: str) -> int:
    """Smart auto-reset: shift upcoming recurring reminders forward after a real call."""
    rows = conn.execute(
        """
        SELECT id, cadence FROM reminders
        WHERE user_id = ? AND member_id = ? AND status = 'upcoming' AND cadence != 'once'
        """,
        (user_id, member_id),
    ).fetchall()
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.replace(microsecond=0).isoformat()
    updated = 0
    for row in rows:
        days = CADENCE_DAYS.get(row["cadence"])
        if not days:
            continue
        next_iso = (now_dt + timedelta(days=days)).replace(microsecond=0).isoformat()
        conn.execute(
            "UPDATE reminders SET scheduled_for = ?, updated_at = ? WHERE id = ?",
            (next_iso, now_iso, row["id"]),
        )
        updated += 1
    return updated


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


def _is_within_two_days(date_str: str) -> bool:
    try:
        target = date.fromisoformat(date_str)
        today = datetime.now(timezone.utc).date()
        delta = (target - today).days
        return 0 <= delta <= 2
    except ValueError:
        return False


@router.get("/calendar", response_model=CalendarResponse)
def get_family_calendar(
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    current_user: UserProfile = Depends(get_current_user),
) -> CalendarResponse:
    """Monthly calendar aggregating reminders, completed calls, family events, and opt-in festivals."""
    today = datetime.now(timezone.utc).date()
    target_month = month or today.strftime("%Y-%m")
    year_str, month_str = target_month.split("-")
    items: List[CalendarItem] = []

    with get_connection() as conn:
        sync_overdue_checkin_reminders(conn, current_user.id)
        rem_rows = conn.execute(
            """
            SELECT r.*, m.name AS member_name
            FROM reminders r
            JOIN family_members m ON r.member_id = m.id
            WHERE r.user_id = ? AND substr(r.scheduled_for, 1, 7) = ?
            """,
            (current_user.id, target_month),
        ).fetchall()
        for r in rem_rows:
            day_str = r["scheduled_for"][:10]
            items.append(
                CalendarItem(
                    id=r["id"],
                    date=day_str,
                    kind="reminder",
                    title=r["title"],
                    subtitle=r["friendly_message"] or f"Call {r['member_name']}",
                    member_id=r["member_id"],
                    member_name=r["member_name"],
                    status=r["status"],
                    is_soon=_is_within_two_days(day_str) and r["status"] == "upcoming",
                )
            )

        call_rows = conn.execute(
            """
            SELECT * FROM call_sessions
            WHERE (caller_user_id = ? OR callee_user_id = ?)
              AND status IN ('accepted', 'ended')
              AND substr(created_at, 1, 7) = ?
            """,
            (current_user.id, current_user.id, target_month),
        ).fetchall()
        for c in call_rows:
            other_name = (
                c["callee_name"] if c["caller_user_id"] == current_user.id else c["caller_name"]
            )
            items.append(
                CalendarItem(
                    id=f"done-{c['id']}",
                    date=c["created_at"][:10],
                    kind="completed_call",
                    title=f"Called {other_name}",
                    subtitle="Connected call",
                    member_id=c["member_id"] if c["caller_user_id"] == current_user.id else None,
                    member_name=other_name,
                    status="completed",
                )
            )

        ev_rows = conn.execute(
            """
            SELECT e.*, m.name AS member_name
            FROM family_events e
            LEFT JOIN family_members m ON e.member_id = m.id
            WHERE e.user_id = ?
            """,
            (current_user.id,),
        ).fetchall()
        for e in ev_rows:
            ev_date = e["event_date"]
            if e["recurring_yearly"]:
                if ev_date[5:7] != month_str:
                    continue
                display_date = f"{year_str}-{ev_date[5:10]}"
            else:
                if not ev_date.startswith(target_month):
                    continue
                display_date = ev_date
            items.append(
                CalendarItem(
                    id=e["id"],
                    date=display_date,
                    kind="event",
                    title=e["title"],
                    subtitle=e["member_name"] or e["event_type"].title(),
                    member_id=e["member_id"],
                    member_name=e["member_name"],
                    event_type=e["event_type"],
                    is_soon=_is_within_two_days(display_date),
                )
            )

    if current_user.show_festival_reminders:
        for mm_dd, fest_name, fest_desc in INDIAN_FESTIVALS:
            if mm_dd[:2] == month_str:
                full_date = f"{year_str}-{mm_dd}"
                items.append(
                    CalendarItem(
                        id=f"fest-{full_date}",
                        date=full_date,
                        kind="festival",
                        title=fest_name,
                        subtitle=fest_desc,
                        event_type="festival",
                        is_soon=_is_within_two_days(full_date),
                    )
                )

    items.sort(key=lambda x: x.date)
    upcoming_events = [
        it for it in items if it.kind in ("event", "festival") and it.is_soon
    ]
    return CalendarResponse(
        month=target_month,
        show_festivals=current_user.show_festival_reminders,
        items=items,
        upcoming_events=upcoming_events,
    )


@router.get("/events", response_model=List[FamilyEvent])
def list_family_events(
    current_user: UserProfile = Depends(get_current_user),
) -> List[FamilyEvent]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT e.*, m.name AS member_name
            FROM family_events e
            LEFT JOIN family_members m ON e.member_id = m.id
            WHERE e.user_id = ?
            ORDER BY e.event_date ASC
            """,
            (current_user.id,),
        ).fetchall()
        return [
            FamilyEvent(
                id=r["id"],
                user_id=r["user_id"],
                member_id=r["member_id"],
                member_name=r["member_name"],
                title=r["title"],
                event_date=r["event_date"],
                event_type=r["event_type"],
                recurring_yearly=bool(r["recurring_yearly"]),
                created_at=r["created_at"],
            )
            for r in rows
        ]


@router.post("/events", response_model=FamilyEvent, status_code=201)
def create_family_event(
    payload: FamilyEventCreate,
    current_user: UserProfile = Depends(get_current_user),
) -> FamilyEvent:
    ev_id = new_id("evt")
    now = utc_now_iso()
    with get_connection() as conn:
        member_name = None
        if payload.member_id:
            m = conn.execute(
                "SELECT name FROM family_members WHERE id = ? AND user_id = ?",
                (payload.member_id, current_user.id),
            ).fetchone()
            if m is None:
                raise HTTPException(status_code=404, detail="Family member not found")
            member_name = m["name"]

        conn.execute(
            """
            INSERT INTO family_events (
                id, user_id, member_id, title, event_date, event_type, recurring_yearly, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ev_id,
                current_user.id,
                payload.member_id,
                payload.title.strip(),
                payload.event_date,
                payload.event_type,
                int(payload.recurring_yearly),
                now,
            ),
        )
    return FamilyEvent(
        id=ev_id,
        user_id=current_user.id,
        member_id=payload.member_id,
        member_name=member_name,
        title=payload.title.strip(),
        event_date=payload.event_date,
        event_type=payload.event_type,
        recurring_yearly=payload.recurring_yearly,
        created_at=now,
    )


@router.delete("/events/{event_id}")
def delete_family_event(
    event_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM family_events WHERE id = ? AND user_id = ?",
            (event_id, current_user.id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Event not found")
        return {"deleted": True, "id": event_id}


@router.post("/check-ins/run", response_model=CheckInRunResult)
async def run_family_checkins(
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> CheckInRunResult:
    """Inspect all added family members, generate due check-in reminders, and email digest."""
    result = await run_checkins_for_user(
        user_id=current_user.id,
        user_email=current_user.email,
        user_name=current_user.name,
        email_notifications=current_user.email_notifications,
        settings=settings,
        force_email=True,
    )
    return CheckInRunResult(**result)


@router.get("", response_model=List[Reminder])
def list_reminders(
    current_user: UserProfile = Depends(get_current_user),
) -> List[Reminder]:
    with get_connection() as conn:
        sync_overdue_checkin_reminders(conn, current_user.id)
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
        friendly = payload.friendly_message.strip() or f"Call {member['name']}"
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


@router.post("/{reminder_id}/email", response_model=EmailSendResult)
async def email_reminder(
    reminder_id: str,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> EmailSendResult:
    with get_connection() as conn:
        rem = _fetch_reminder(conn, reminder_id, current_user.id)
    result = await send_reminder_email(
        to_email=current_user.email,
        recipient_name=current_user.name,
        member_name=rem.member_name or "Family",
        reminder_title=rem.title,
        friendly_message=rem.friendly_message,
        scheduled_for=rem.scheduled_for,
        settings=settings,
    )
    return EmailSendResult(**result)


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
