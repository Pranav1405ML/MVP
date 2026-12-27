from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import LanguageCode, UserProfile, VoicePostcard, VoicePostcardCreate
from ..services.email import send_postcard_email
from ..services.matching import find_matching_user
from ..services.sarvam import synthesize_speech, translate_text

router = APIRouter(prefix="/api/postcards", tags=["postcards"])


def _row_to_postcard(row) -> VoicePostcard:
    return VoicePostcard(
        id=row["id"],
        sender_user_id=row["sender_user_id"],
        sender_name=row["sender_name"],
        recipient_user_id=row["recipient_user_id"],
        member_id=row["member_id"],
        reminder_id=row["reminder_id"],
        original_text=row["original_text"],
        translated_text=row["translated_text"],
        source_language=row["source_language"],
        target_language=row["target_language"],
        audio_base64=row["audio_base64"],
        audio_mime_type=row["audio_mime_type"],
        use_browser_speech_fallback=bool(row["use_browser_speech_fallback"]),
        mode=row["mode"],
        is_read=bool(row["is_read"]),
        created_at=row["created_at"],
    )


@router.get("", response_model=List[VoicePostcard])
def list_postcards(
    current_user: UserProfile = Depends(get_current_user),
) -> List[VoicePostcard]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM voice_postcards
            WHERE recipient_user_id = ? OR sender_user_id = ?
            ORDER BY created_at DESC
            LIMIT 30
            """,
            (current_user.id, current_user.id),
        ).fetchall()
        return [_row_to_postcard(r) for r in rows]


@router.post("", response_model=VoicePostcard, status_code=201)
async def send_voice_postcard(
    payload: VoicePostcardCreate,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VoicePostcard:
    """Busy-Day Rescue: translate & synthesize a short voice note and snooze reminder by 1 day."""
    with get_connection() as conn:
        member_row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if member_row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        matched = find_matching_user(conn, current_user.id, member_row)
        recipient_id = matched["id"] if matched else None
        recipient_email = (
            matched["email"]
            if matched and matched.get("email_notifications", 1)
            else (member_row["email"] or "").strip()
        )
        recipient_name = matched["name"] if matched else member_row["name"]
        target_lang: LanguageCode = (
            matched["preferred_language"]
            if matched
            else member_row["preferred_language"]
        )

    src_lang: LanguageCode = payload.source_language or current_user.preferred_language
    translated = await translate_text(
        text=payload.text.strip(),
        source_language=src_lang,
        target_language=target_lang,
        settings=settings,
    )
    tts = await synthesize_speech(
        text=translated["translated_text"],
        language=target_lang,
        settings=settings,
    )

    postcard_id = new_id("pcd")
    now = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO voice_postcards (
                id, sender_user_id, sender_name, recipient_user_id, member_id,
                reminder_id, original_text, translated_text, source_language,
                target_language, audio_base64, audio_mime_type,
                use_browser_speech_fallback, mode, is_read, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                postcard_id,
                current_user.id,
                current_user.name,
                recipient_id,
                payload.member_id,
                payload.reminder_id,
                payload.text.strip(),
                translated["translated_text"],
                src_lang,
                target_lang,
                tts["audio_base64"],
                tts["audio_mime_type"],
                int(tts["use_browser_speech_fallback"]),
                translated["mode"],
                now,
            ),
        )
        if payload.reminder_id:
            tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).replace(
                microsecond=0
            ).isoformat()
            conn.execute(
                """
                UPDATE reminders
                SET scheduled_for = ?, status = 'upcoming', updated_at = ?
                WHERE id = ? AND user_id = ?
                """,
                (tomorrow, now, payload.reminder_id, current_user.id),
            )
        row = conn.execute(
            "SELECT * FROM voice_postcards WHERE id = ?", (postcard_id,)
        ).fetchone()
        postcard = _row_to_postcard(row)

    if recipient_email:
        send_postcard_email(
            to_email=recipient_email,
            recipient_name=recipient_name,
            sender_name=current_user.name,
            original_text=postcard.original_text,
            translated_text=postcard.translated_text,
            settings=settings,
        )
    return postcard


@router.post("/{postcard_id}/read", response_model=VoicePostcard)
def mark_postcard_read(
    postcard_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> VoicePostcard:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM voice_postcards WHERE id = ? AND recipient_user_id = ?",
            (postcard_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Voice postcard not found")
        conn.execute(
            "UPDATE voice_postcards SET is_read = 1 WHERE id = ?",
            (postcard_id,),
        )
        updated = conn.execute(
            "SELECT * FROM voice_postcards WHERE id = ?", (postcard_id,)
        ).fetchone()
        return _row_to_postcard(updated)
