from __future__ import annotations

from fastapi import APIRouter, Depends

from ..auth import get_current_user, row_to_user_profile
from ..config import Settings, get_settings
from ..database import get_connection, utc_now_iso
from ..models import UserProfile, UserSettingsUpdate
from ..services.sarvam import LANGUAGE_LABELS

router = APIRouter(tags=["system"])


@router.get("/api/health")
def health_check() -> dict:
    return {"status": "ok", "service": "call-family-more-api"}


@router.get("/api/system/status")
def system_status(settings: Settings = Depends(get_settings)) -> dict:
    sarvam_live = settings.has_sarvam_key
    llm_live = settings.has_llm_key
    return {
        "mode": "live" if sarvam_live else "demo",
        "sarvam_live": sarvam_live,
        "llm_live": llm_live,
        "webrtc_signaling": "ready",
        "banner_title": "Sarvam AI Live" if sarvam_live else "Demo Voice Mode",
        "banner_description": (
            "Speech-to-text, translation, and voice synthesis use live Sarvam AI."
            if sarvam_live
            else "SARVAM_API_KEY not set. Using simulated fallback."
        ),
        "supported_languages": [
            {"code": code, "label": label} for code, label in LANGUAGE_LABELS.items()
        ],
    }


@router.get("/api/settings", response_model=UserProfile)
def get_user_settings(
    current_user: UserProfile = Depends(get_current_user),
) -> UserProfile:
    return current_user


@router.put("/api/settings", response_model=UserProfile)
def update_user_settings(
    payload: UserSettingsUpdate,
    current_user: UserProfile = Depends(get_current_user),
) -> UserProfile:
    updates = payload.model_dump(exclude_unset=True)
    merged = current_user.model_copy(update=updates)
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE users
            SET name = ?, city = ?, preferred_language = ?,
                senior_mode = ?, high_contrast = ?, voice_assisted_cues = ?,
                auto_play_translated_tts = ?, show_festival_reminders = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                merged.name.strip(),
                merged.city.strip(),
                merged.preferred_language,
                int(merged.senior_mode),
                int(merged.high_contrast),
                int(merged.voice_assisted_cues),
                int(merged.auto_play_translated_tts),
                int(merged.show_festival_reminders),
                utc_now_iso(),
                current_user.id,
            ),
        )
        row = conn.execute(
            "SELECT * FROM users WHERE id = ?", (current_user.id,)
        ).fetchone()
        return row_to_user_profile(row)
