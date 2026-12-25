from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, UploadFile

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..models import (
    LanguageCode,
    TTSRequest,
    TTSResponse,
    TranslateRequest,
    TranslateResponse,
    UserProfile,
    VoiceTurnRequest,
    VoiceTurnResponse,
)
from ..services.sarvam import synthesize_speech, transcribe_audio, translate_text

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.post("/translate", response_model=TranslateResponse)
async def api_translate(
    payload: TranslateRequest,
    _user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> TranslateResponse:
    result = await translate_text(
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        settings=settings,
    )
    return TranslateResponse(**result)


@router.post("/tts", response_model=TTSResponse)
async def api_tts(
    payload: TTSRequest,
    _user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> TTSResponse:
    result = await synthesize_speech(
        text=payload.text,
        language=payload.language,
        settings=settings,
        speaker=payload.speaker,
    )
    return TTSResponse(**result)


@router.post("/stt")
async def api_stt(
    audio: UploadFile = File(...),
    language_code: LanguageCode = Form("en-IN"),
    _user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    audio_bytes = await audio.read()
    return await transcribe_audio(
        audio_bytes=audio_bytes,
        filename=audio.filename or "speech.webm",
        content_type=audio.content_type or "audio/webm",
        language_hint=language_code,
        settings=settings,
    )


@router.post("/turn", response_model=VoiceTurnResponse)
async def api_voice_turn(
    payload: VoiceTurnRequest,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VoiceTurnResponse:
    speaker_name = payload.speaker_name.strip() or current_user.name
    translated = await translate_text(
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        settings=settings,
    )
    tts_data = {
        "audio_base64": None,
        "audio_mime_type": None,
        "use_browser_speech_fallback": True,
    }
    if payload.include_tts:
        tts = await synthesize_speech(
            text=translated["translated_text"],
            language=payload.target_language,
            settings=settings,
        )
        tts_data.update(
            {
                "audio_base64": tts["audio_base64"],
                "audio_mime_type": tts["audio_mime_type"],
                "use_browser_speech_fallback": tts["use_browser_speech_fallback"],
            }
        )

    return VoiceTurnResponse(
        speaker_role=payload.speaker_role,
        speaker_name=speaker_name,
        original_text=payload.text,
        translated_text=translated["translated_text"],
        source_language=payload.source_language,
        target_language=payload.target_language,
        audio_base64=tts_data["audio_base64"],
        audio_mime_type=tts_data["audio_mime_type"],
        use_browser_speech_fallback=tts_data["use_browser_speech_fallback"],
        mode=translated["mode"],
        provider=translated["provider"],
        note=translated["note"],
    )
