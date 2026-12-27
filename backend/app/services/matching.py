from __future__ import annotations

import re
from typing import Optional


def digits_only(value: str) -> str:
    return re.sub(r"\D", "", value or "")


def find_matching_user(conn, current_user_id: str, member_row) -> Optional[dict]:
    """Match a family_members row to a registered Famili user via email, phone, or unique name."""
    email = (member_row["email"] or "").strip().lower()
    phone_digits = digits_only(member_row["phone_hint"] or "")
    name = (member_row["name"] or "").strip().lower()

    if email:
        row = conn.execute(
            "SELECT * FROM users WHERE lower(email) = ? AND id != ?",
            (email, current_user_id),
        ).fetchone()
        if row:
            return dict(row)

    if len(phone_digits) >= 10:
        last10 = phone_digits[-10:]
        candidates = conn.execute(
            "SELECT * FROM users WHERE id != ?", (current_user_id,)
        ).fetchall()
        for c in candidates:
            c_digits = digits_only(c["phone"])
            if c_digits == phone_digits or (len(c_digits) >= 10 and c_digits[-10:] == last10):
                return dict(c)

    if not email and len(phone_digits) < 10 and name:
        matches = conn.execute(
            "SELECT * FROM users WHERE lower(name) = ? AND id != ?",
            (name, current_user_id),
        ).fetchall()
        if len(matches) == 1:
            return dict(matches[0])

    return None
