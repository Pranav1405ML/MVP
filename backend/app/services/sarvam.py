from __future__ import annotations

import logging
from typing import Dict

import httpx

from ..config import Settings
from ..models import LanguageCode

logger = logging.getLogger(__name__)

LANGUAGE_LABELS: Dict[str, str] = {
    "en-IN": "English",
    "hi-IN": "Hindi (हिन्दी)",
    "ta-IN": "Tamil (தமிழ்)",
    "te-IN": "Telugu (తెలుగు)",
    "mr-IN": "Marathi (मराठी)",
    "kn-IN": "Kannada (ಕನ್ನಡ)",
    "bn-IN": "Bengali (বাংলা)",
    "gu-IN": "Gujarati (ગુજરાતી)",
}


async def translate_text(
    text: str,
    source_language: LanguageCode,
    target_language: LanguageCode,
    settings: Settings,
) -> dict:
    if source_language == target_language:
        return {
            "source_text": text,
            "translated_text": text,
            "source_language": source_language,
            "target_language": target_language,
            "mode": "live" if settings.has_sarvam_key else "demo",
            "provider": "passthrough",
            "note": "Same language.",
        }

    if settings.has_sarvam_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_base_url.rstrip('/')}/translate",
                    headers={
                        "api-subscription-key": settings.sarvam_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "input": text,
                        "source_language_code": source_language,
                        "target_language_code": target_language,
                        "model": "mayura:v1",
                        "mode": "formal",
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                translated = data.get("translated_text") or data.get("output")
                if translated:
                    return {
                        "source_text": text,
                        "translated_text": translated,
                        "source_language": source_language,
                        "target_language": target_language,
                        "mode": "live",
                        "provider": "sarvam-mayura-v1",
                        "note": "Sarvam AI",
                    }
        except Exception as exc:
            logger.warning("Sarvam translate failed: %s", exc)
            return {
                "source_text": text,
                "translated_text": f"[Fallback] {text}",
                "source_language": source_language,
                "target_language": target_language,
                "mode": "demo",
                "provider": "fallback",
                "note": f"Sarvam error ({type(exc).__name__}).",
            }

    return {
        "source_text": text,
        "translated_text": f"[Demo {LANGUAGE_LABELS.get(target_language, target_language)}] {text}",
        "source_language": source_language,
        "target_language": target_language,
        "mode": "demo",
        "provider": "demo-fallback",
        "note": "SARVAM_API_KEY not configured.",
    }


async def synthesize_speech(
    text: str,
    language: LanguageCode,
    settings: Settings,
    speaker: str = "priya",
) -> dict:
    resolved_speaker = "priya" if speaker == "anushka" else speaker
    if settings.has_sarvam_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_base_url.rstrip('/')}/text-to-speech",
                    headers={
                        "api-subscription-key": settings.sarvam_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "text": text[:500],
                        "target_language_code": language,
                        "speaker": resolved_speaker,
                        "model": "bulbul:v3",
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                audios = data.get("audios") or []
                if audios:
                    return {
                        "audio_base64": audios[0],
                        "audio_mime_type": "audio/wav",
                        "use_browser_speech_fallback": False,
                        "mode": "live",
                        "provider": "sarvam-bulbul-v3",
                        "note": "Sarvam AI",
                    }
        except Exception as exc:
            logger.warning("Sarvam TTS failed: %s", exc)
            return {
                "audio_base64": None,
                "audio_mime_type": None,
                "use_browser_speech_fallback": True,
                "mode": "demo",
                "provider": "browser-speech-synthesis",
                "note": f"Sarvam TTS error ({type(exc).__name__}).",
            }

    return {
        "audio_base64": None,
        "audio_mime_type": None,
        "use_browser_speech_fallback": True,
        "mode": "demo",
        "provider": "browser-speech-synthesis",
        "note": "Browser speech fallback.",
    }


async def transcribe_audio(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language_hint: LanguageCode,
    settings: Settings,
) -> dict:
    if settings.has_sarvam_key and audio_bytes:
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                files = {
                    "file": (
                        filename or "speech.webm",
                        audio_bytes,
                        content_type or "audio/webm",
                    )
                }
                data = {
                    "model": "saaras:v3",
                    "language_code": language_hint,
                }
                resp = await client.post(
                    f"{settings.sarvam_base_url.rstrip('/')}/speech-to-text",
                    headers={"api-subscription-key": settings.sarvam_api_key},
                    files=files,
                    data=data,
                )
                resp.raise_for_status()
                payload = resp.json()
                transcript = payload.get("transcript", "").strip()
                if transcript:
                    return {
                        "transcript": transcript,
                        "language_code": payload.get("language_code") or language_hint,
                        "mode": "live",
                        "provider": "sarvam-saaras-v3",
                        "note": "Sarvam AI",
                    }
        except Exception as exc:
            logger.warning("Sarvam STT failed: %s", exc)
            return {
                "transcript": "",
                "language_code": language_hint,
                "mode": "demo",
                "provider": "stt-error",
                "note": f"Sarvam STT error ({type(exc).__name__}).",
            }

    return {
        "transcript": "",
        "language_code": language_hint,
        "mode": "demo",
        "provider": "stt-unconfigured",
        "note": "SARVAM_API_KEY not configured.",
    }


async def sarvam_chat_complete(
    prompt: str,
    settings: Settings,
    system_prompt: str = "You are a warm, culturally sensitive Indian family assistant. Always respond with valid JSON only.",
    model: str = "sarvam-105b-conversations",
    max_tokens: int = 1024,
    temperature: float = 0.5,
    messages: list[dict[str, str]] | None = None,
) -> str:
    """Call Sarvam AI /v2/chat/completions and return the assistant message content."""
    chat_messages = (
        messages
        if messages is not None
        else [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ]
    )
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            f"{settings.sarvam_base_url.rstrip('/')}/v2/chat/completions",
            headers={
                "api-subscription-key": settings.sarvam_api_key,
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": chat_messages,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "response_format": {"type": "json_object"},
            },
        )
        resp.raise_for_status()
        payload = resp.json()
        return payload["choices"][0]["message"]["content"]
