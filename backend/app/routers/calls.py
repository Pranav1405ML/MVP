from __future__ import annotations

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    CallLanguageUpdate,
    CallSession,
    CallStartRequest,
    CallSyncResponse,
    CallTurnEvent,
    CallTurnSubmitRequest,
    LanguageCode,
    UserProfile,
)
from ..services.sarvam import synthesize_speech, translate_text

router = APIRouter(prefix="/api/calls", tags=["calls"])


def _digits_only(value: str) -> str:
    return re.sub(r"\D", "", value or "")


def _find_matching_user(conn, current_user_id: str, member_row) -> Optional[dict]:
    email = (member_row["email"] or "").strip().lower()
    phone_digits = _digits_only(member_row["phone_hint"] or "")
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
            c_digits = _digits_only(c["phone"])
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


def _row_to_session(row) -> CallSession:
    return CallSession(
        id=row["id"],
        room_id=row["room_id"],
        member_id=row["member_id"],
        caller_user_id=row["caller_user_id"],
        caller_name=row["caller_name"],
        caller_language=row["caller_language"],
        callee_user_id=row["callee_user_id"],
        callee_name=row["callee_name"],
        callee_language=row["callee_language"],
        callee_registered=bool(row["callee_user_id"]),
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_turn(row) -> CallTurnEvent:
    return CallTurnEvent(
        seq=row["seq"],
        call_id=row["call_id"],
        sender_user_id=row["sender_user_id"],
        sender_name=row["sender_name"],
        original_text=row["original_text"],
        translated_text=row["translated_text"],
        source_language=row["source_language"],
        target_language=row["target_language"],
        audio_base64=row["audio_base64"],
        audio_mime_type=row["audio_mime_type"],
        use_browser_speech_fallback=bool(row["use_browser_speech_fallback"]),
        mode=row["mode"],
        created_at=row["created_at"],
    )


def _get_authorized_session(conn, call_id: str, user_id: str):
    row = conn.execute(
        "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Call not found")
    if row["caller_user_id"] != user_id and row["callee_user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Not a participant of this call")
    return row


@router.post("/start", response_model=CallSession, status_code=201)
def start_call(
    payload: CallStartRequest,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    now = utc_now_iso()
    call_id = new_id("call")
    room_id = f"room-{call_id}"

    with get_connection() as conn:
        member_row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if member_row is None:
            raise HTTPException(status_code=404, detail="Family member not found")

        # End any previous unresolved ringing call from this caller
        conn.execute(
            """
            UPDATE call_sessions
            SET status = 'ended', updated_at = ?
            WHERE caller_user_id = ? AND status = 'ringing'
            """,
            (now, current_user.id),
        )

        matched_user = _find_matching_user(conn, current_user.id, member_row)
        callee_user_id = matched_user["id"] if matched_user else None
        callee_name = matched_user["name"] if matched_user else member_row["name"]
        callee_language = (
            matched_user["preferred_language"]
            if matched_user
            else member_row["preferred_language"]
        )

        conn.execute(
            """
            INSERT INTO call_sessions (
                id, room_id, member_id, caller_user_id, caller_name, caller_language,
                callee_user_id, callee_name, callee_language, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ringing', ?, ?)
            """,
            (
                call_id,
                room_id,
                member_row["id"],
                current_user.id,
                current_user.name,
                current_user.preferred_language,
                callee_user_id,
                callee_name,
                callee_language,
                now,
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
        ).fetchone()
        return _row_to_session(row)


@router.get("/incoming", response_model=Optional[CallSession])
def get_incoming_call(
    current_user: UserProfile = Depends(get_current_user),
) -> Optional[CallSession]:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT * FROM call_sessions
            WHERE callee_user_id = ? AND status = 'ringing'
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (current_user.id,),
        ).fetchone()
        if row is None:
            return None
        return _row_to_session(row)


@router.get("/{call_id}", response_model=CallSession)
def get_call_session(
    call_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    with get_connection() as conn:
        row = _get_authorized_session(conn, call_id, current_user.id)
        return _row_to_session(row)


@router.post("/{call_id}/accept", response_model=CallSession)
def accept_call(
    call_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    with get_connection() as conn:
        row = _get_authorized_session(conn, call_id, current_user.id)
        if row["callee_user_id"] != current_user.id:
            raise HTTPException(status_code=403, detail="Only the recipient can accept this call")
        if row["status"] == "ended":
            raise HTTPException(status_code=400, detail="Call already ended")
        conn.execute(
            """
            UPDATE call_sessions
            SET status = 'accepted', callee_language = ?, updated_at = ?
            WHERE id = ?
            """,
            (current_user.preferred_language, utc_now_iso(), call_id),
        )
        updated = conn.execute(
            "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
        ).fetchone()
        return _row_to_session(updated)


@router.post("/{call_id}/decline", response_model=CallSession)
def decline_call(
    call_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    with get_connection() as conn:
        row = _get_authorized_session(conn, call_id, current_user.id)
        if row["callee_user_id"] != current_user.id:
            raise HTTPException(status_code=403, detail="Only the recipient can decline this call")
        conn.execute(
            "UPDATE call_sessions SET status = 'declined', updated_at = ? WHERE id = ?",
            (utc_now_iso(), call_id),
        )
        updated = conn.execute(
            "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
        ).fetchone()
        return _row_to_session(updated)


@router.post("/{call_id}/end", response_model=CallSession)
def end_call(
    call_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    with get_connection() as conn:
        _get_authorized_session(conn, call_id, current_user.id)
        conn.execute(
            "UPDATE call_sessions SET status = 'ended', updated_at = ? WHERE id = ?",
            (utc_now_iso(), call_id),
        )
        updated = conn.execute(
            "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
        ).fetchone()
        return _row_to_session(updated)


@router.put("/{call_id}/language", response_model=CallSession)
def update_my_call_language(
    call_id: str,
    payload: CallLanguageUpdate,
    current_user: UserProfile = Depends(get_current_user),
) -> CallSession:
    with get_connection() as conn:
        row = _get_authorized_session(conn, call_id, current_user.id)
        col = (
            "caller_language"
            if row["caller_user_id"] == current_user.id
            else "callee_language"
        )
        conn.execute(
            f"UPDATE call_sessions SET {col} = ?, updated_at = ? WHERE id = ?",
            (payload.language, utc_now_iso(), call_id),
        )
        updated = conn.execute(
            "SELECT * FROM call_sessions WHERE id = ?", (call_id,)
        ).fetchone()
        return _row_to_session(updated)


@router.post("/{call_id}/turn", response_model=CallTurnEvent, status_code=201)
async def submit_call_turn(
    call_id: str,
    payload: CallTurnSubmitRequest,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> CallTurnEvent:
    with get_connection() as conn:
        row = _get_authorized_session(conn, call_id, current_user.id)
        if row["status"] in ("declined", "ended"):
            raise HTTPException(status_code=400, detail="Call is no longer active")
        is_caller = row["caller_user_id"] == current_user.id
        src_lang: LanguageCode = payload.source_language or (
            row["caller_language"] if is_caller else row["callee_language"]
        )
        tgt_lang: LanguageCode = payload.target_language or (
            row["callee_language"] if is_caller else row["caller_language"]
        )

    translated = await translate_text(
        text=payload.text,
        source_language=src_lang,
        target_language=tgt_lang,
        settings=settings,
    )
    tts = await synthesize_speech(
        text=translated["translated_text"],
        language=tgt_lang,
        settings=settings,
    )

    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO call_turns (
                call_id, sender_user_id, sender_name, original_text, translated_text,
                source_language, target_language, audio_base64, audio_mime_type,
                use_browser_speech_fallback, mode, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                call_id,
                current_user.id,
                current_user.name,
                payload.text.strip(),
                translated["translated_text"],
                src_lang,
                tgt_lang,
                tts["audio_base64"],
                tts["audio_mime_type"],
                int(tts["use_browser_speech_fallback"]),
                translated["mode"],
                now,
            ),
        )
        turn_row = conn.execute(
            "SELECT * FROM call_turns WHERE seq = ?", (cur.lastrowid,)
        ).fetchone()
        return _row_to_turn(turn_row)


@router.get("/{call_id}/sync", response_model=CallSyncResponse)
def sync_call(
    call_id: str,
    after_seq: int = Query(default=0, ge=0),
    current_user: UserProfile = Depends(get_current_user),
) -> CallSyncResponse:
    with get_connection() as conn:
        session_row = _get_authorized_session(conn, call_id, current_user.id)
        turn_rows = conn.execute(
            "SELECT * FROM call_turns WHERE call_id = ? AND seq > ? ORDER BY seq ASC",
            (call_id, after_seq),
        ).fetchall()
        return CallSyncResponse(
            session=_row_to_session(session_row),
            turns=[_row_to_turn(r) for r in turn_rows],
        )
