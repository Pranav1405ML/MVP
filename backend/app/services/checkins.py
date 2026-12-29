from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from ..config import Settings
from ..database import get_connection, new_id, utc_now_iso
from .email import send_checkin_digest_email


def compute_days_since(
    last_contact_at: Optional[str], created_at: Optional[str]
) -> int:
    ref = last_contact_at or created_at
    if not ref:
        return 0
    try:
        dt = datetime.fromisoformat(ref.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = datetime.now(timezone.utc) - dt
        return max(0, delta.days)
    except Exception:
        return 0


def _cadence_for_days(days: int) -> str:
    if days <= 1:
        return "daily"
    if days <= 4:
        return "every_3_days"
    if days <= 10:
        return "weekly"
    if days <= 20:
        return "biweekly"
    return "monthly"


def sync_overdue_checkin_reminders(conn, user_id: str) -> Tuple[List[dict], int]:
    """Scan every family member for a user and ensure overdue ones have an upcoming check-in reminder."""
    members = conn.execute(
        "SELECT * FROM family_members WHERE user_id = ? ORDER BY created_at ASC",
        (user_id,),
    ).fetchall()

    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.replace(microsecond=0).isoformat()
    cooldown_cutoff = (now_dt - timedelta(hours=24)).replace(microsecond=0).isoformat()

    due_members: List[dict] = []
    reminders_created = 0

    for m in members:
        days_since = compute_days_since(m["last_contact_at"], m["created_at"])
        freq = int(m["check_in_frequency_days"] or 3)
        if days_since < freq:
            continue

        # Check if there's already an upcoming reminder OR one dismissed/completed within last 24h
        existing = conn.execute(
            """
            SELECT id, status, updated_at FROM reminders
            WHERE user_id = ? AND member_id = ?
              AND (status = 'upcoming' OR updated_at >= ?)
            LIMIT 1
            """,
            (user_id, m["id"], cooldown_cutoff),
        ).fetchone()

        created_here = False
        if existing is None:
            rem_id = new_id("rem")
            friendly = (
                f"It's been {days_since} days since you spoke with {m['name']}."
                if m["last_contact_at"]
                else f"You added {m['name']} {days_since} days ago — say hello today!"
            )
            conn.execute(
                """
                INSERT INTO reminders (
                    id, user_id, member_id, title, friendly_message, scheduled_for,
                    cadence, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming', ?, ?)
                """,
                (
                    rem_id,
                    user_id,
                    m["id"],
                    f"Check in with {m['name']}",
                    friendly,
                    now_iso,
                    _cadence_for_days(freq),
                    now_iso,
                    now_iso,
                ),
            )
            reminders_created += 1
            created_here = True

        due_members.append(
            {
                "member_id": m["id"],
                "name": m["name"],
                "relationship": m["relationship"],
                "days_since_contact": days_since,
                "check_in_frequency_days": freq,
                "last_checkin_email_at": m["last_checkin_email_at"]
                if "last_checkin_email_at" in m.keys()
                else None,
                "reminder_created": created_here,
            }
        )

    return due_members, reminders_created


async def run_checkins_for_user(
    user_id: str,
    user_email: str,
    user_name: str,
    email_notifications: bool,
    settings: Settings,
    force_email: bool = False,
) -> dict:
    """Check all family members for one user, create due reminders, and email digest."""
    with get_connection() as conn:
        cnt_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM family_members WHERE user_id = ?", (user_id,)
        ).fetchone()
        total_members = int(cnt_row["cnt"]) if cnt_row else 0
        due_members, reminders_created = sync_overdue_checkin_reminders(conn, user_id)

    now_dt = datetime.now(timezone.utc)
    cutoff = now_dt - timedelta(hours=24)

    members_to_email = []
    for m in due_members:
        if force_email:
            members_to_email.append(m)
        else:
            last_emailed = m.get("last_checkin_email_at")
            if not last_emailed:
                members_to_email.append(m)
            else:
                try:
                    dt = datetime.fromisoformat(last_emailed.replace("Z", "+00:00"))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    if dt <= cutoff:
                        members_to_email.append(m)
                except Exception:
                    members_to_email.append(m)

    email_result = None
    if members_to_email and email_notifications:
        email_result = await send_checkin_digest_email(
            to_email=user_email,
            user_name=user_name,
            due_members=members_to_email,
            settings=settings,
        )
        if email_result.get("sent"):
            now_iso = utc_now_iso()
            with get_connection() as conn:
                for m in members_to_email:
                    conn.execute(
                        "UPDATE family_members SET last_checkin_email_at = ? WHERE id = ? AND user_id = ?",
                        (now_iso, m["member_id"], user_id),
                    )
    elif due_members and not email_notifications:
        email_result = {
            "sent": False,
            "mode": "skipped",
            "recipient": user_email,
            "note": "Email notifications are turned off in Settings.",
        }

    return {
        "checked_members": total_members,
        "due_members": [
            {
                "member_id": m["member_id"],
                "name": m["name"],
                "relationship": m["relationship"],
                "days_since_contact": m["days_since_contact"],
                "check_in_frequency_days": m["check_in_frequency_days"],
                "reminder_created": m["reminder_created"],
            }
            for m in due_members
        ],
        "reminders_created": reminders_created,
        "email_result": email_result,
    }


async def run_all_users_checkins(settings: Settings) -> None:
    """Periodic background sweep across all users for overdue family check-ins."""
    with get_connection() as conn:
        users = conn.execute(
            "SELECT id, email, name, email_notifications FROM users"
        ).fetchall()

    for u in users:
        await run_checkins_for_user(
            user_id=u["id"],
            user_email=u["email"],
            user_name=u["name"],
            email_notifications=bool(u["email_notifications"]),
            settings=settings,
            force_email=False,
        )
