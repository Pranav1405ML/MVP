from __future__ import annotations

import json
import logging
import re
from typing import Any, Dict, List

import httpx

from ..config import Settings
from ..models import ConversationStarter, LanguageCode, MemoryType
from .sarvam import LANGUAGE_LABELS, sarvam_chat_complete, translate_text

logger = logging.getLogger(__name__)


def _parse_json_payload(raw: str):
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
    return json.loads(cleaned)


def _days_since(iso_str: str | None) -> int | None:
    if not iso_str:
        return None
    from datetime import datetime, timezone

    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        delta = datetime.now(timezone.utc) - dt
        return max(0, delta.days)
    except Exception:
        return None


def _heuristic_structured_data(memory_type: MemoryType, source_text: str) -> Dict[str, Any]:
    lines = [ln.strip("-• ").strip() for ln in re.split(r"[\n.;]+", source_text) if ln.strip()]
    if memory_type == "recipe":
        ingredients = [ln for ln in lines if any(w in ln.lower() for w in ("cup", "spoon", "tsp", "tbsp", "gram", "ghee", "salt", "sugar", "milk", "carrot", "mango", "oil", "spice", "masala", "water"))]
        steps = [ln for ln in lines if ln not in ingredients]
        return {
            "ingredients": (ingredients or lines[:2])[:6],
            "steps": (steps or lines)[:6],
        }
    if memory_type == "care_note":
        return {
            "action_items": lines[:5],
            "follow_up_date": "",
        }
    if memory_type == "story":
        return {
            "takeaway": lines[0] if lines else source_text[:120],
        }
    return {}


async def generate_conversation_starters(
    member: dict,
    caller_language: LanguageCode,
    context: str,
    mode_focus: str,
    settings: Settings,
) -> dict:
    member_name = member["name"]
    relationship = member["relationship"]
    member_lang: LanguageCode = member["preferred_language"]
    interests: List[str] = member.get("interests", [])
    days_ago = _days_since(member.get("last_contact_at"))
    last_summary = member.get("last_contact_summary", "")

    if settings.gemini_api_key.strip():
        try:
            prompt = (
                f"You are a warm, culturally sensitive Indian family conversation helper. "
                f"Generate 3 brief, natural conversation prompts for a call with {member_name} ({relationship}), "
                f"who prefers {LANGUAGE_LABELS.get(member_lang, member_lang)} and enjoys {', '.join(interests) or 'family updates'}. "
                f"Last call was {days_ago if days_ago is not None else 'a few'} days ago ({last_summary}). "
                f"Focus: {mode_focus}. User context: {context or 'regular warm check-in'}. "
                f"Return strict JSON list of 3 objects with keys: category (one of starter, silence_breaker, gentle_checkin), "
                f"prompt_caller_language (in {caller_language}), prompt_member_language (in {member_lang}), "
                f"why_it_helps, topic_tag."
            )
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
                    params={"key": settings.gemini_api_key.strip()},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                items = _parse_json_payload(raw)
                if isinstance(items, dict):
                    items = items.get("starters", [])
                starters = [
                    ConversationStarter(
                        id=f"st-{idx + 1}",
                        category=item.get("category", "starter")
                        if item.get("category") in ("starter", "silence_breaker", "gentle_checkin")
                        else "starter",
                        prompt_caller_language=item["prompt_caller_language"],
                        prompt_member_language=item["prompt_member_language"],
                        why_it_helps=item.get("why_it_helps", "Keeps the conversation warm and personal."),
                        topic_tag=item.get("topic_tag", "family"),
                    )
                    for idx, item in enumerate(items[:3])
                ]
                if starters:
                    return {
                        "member_id": member["id"],
                        "member_name": member_name,
                        "caller_language": caller_language,
                        "member_language": member_lang,
                        "starters": [s.model_dump() for s in starters],
                        "mode": "live",
                        "provider": "gemini-2.0-flash",
                        "note": "Live personalized conversation starters generated by Gemini.",
                    }
        except Exception as exc:
            logger.warning("Gemini starter generation failed, trying next provider: %s", exc)

    if settings.has_sarvam_key:
        try:
            prompt = (
                f"Generate 3 brief, natural, warm conversation prompts for a family call with {member_name} ({relationship}), "
                f"who prefers {LANGUAGE_LABELS.get(member_lang, member_lang)} and enjoys {', '.join(interests) or 'family updates'}. "
                f"Last call was {days_ago if days_ago is not None else 'a few'} days ago ({last_summary}). "
                f"Focus: {mode_focus}. User context: {context or 'regular warm check-in'}. "
                f'Return a JSON object with key "starters" containing a list of 3 objects, each with keys: '
                f"category (one of starter, silence_breaker, gentle_checkin), "
                f"prompt_caller_language (in {caller_language}), prompt_member_language (in {member_lang}), "
                f"why_it_helps, topic_tag."
            )
            raw = await sarvam_chat_complete(prompt, settings)
            parsed = _parse_json_payload(raw)
            items = parsed.get("starters", parsed) if isinstance(parsed, dict) else parsed
            starters = [
                ConversationStarter(
                    id=f"st-{idx + 1}",
                    category=item.get("category", "starter")
                    if item.get("category") in ("starter", "silence_breaker", "gentle_checkin")
                    else "starter",
                    prompt_caller_language=item["prompt_caller_language"],
                    prompt_member_language=item["prompt_member_language"],
                    why_it_helps=item.get("why_it_helps", "Keeps the conversation warm and personal."),
                    topic_tag=item.get("topic_tag", "family"),
                )
                for idx, item in enumerate(items[:3])
            ]
            if starters:
                return {
                    "member_id": member["id"],
                    "member_name": member_name,
                    "caller_language": caller_language,
                    "member_language": member_lang,
                    "starters": [s.model_dump() for s in starters],
                    "mode": "live",
                    "provider": "sarvam-105b-conversations",
                    "note": "Live personalized conversation starters generated by Sarvam AI.",
                }
        except Exception as exc:
            logger.warning("Sarvam chat starter generation failed, using curated fallback: %s", exc)

    primary_interest = interests[0] if interests else "daily life"
    secondary_interest = interests[1] if len(interests) > 1 else "favorite food"

    base_prompts = [
        (
            "starter",
            f"Hi {member_name}, I was just thinking about your {primary_interest.lower()} — anything new this week?",
            f"Opens warmly with something {member_name} genuinely loves talking about.",
            primary_interest,
        ),
        (
            "silence_breaker",
            f"Wait, remind me how you make {secondary_interest.lower()} so special — I want to try it here!",
            "Turns a quiet pause into a proud teaching moment where they lead the story.",
            secondary_interest,
        ),
        (
            "gentle_checkin",
            (
                f"It's been {days_ago} days since we last spoke — how is your energy and sleep this week?"
                if days_ago is not None
                else "How has your week felt overall — are you getting enough rest and evening walks?"
            ),
            "Shows genuine care for wellbeing without sounding formal or rushed.",
            "Wellbeing check-in",
        ),
    ]

    if last_summary:
        base_prompts[0] = (
            "starter",
            f"Last time we talked about: {last_summary.rstrip('.')}. How did that go afterwards?",
            "Shows you truly remembered details from your previous conversation.",
            "Follow-up",
        )

    if context.strip():
        base_prompts[1] = (
            "silence_breaker",
            f"I wanted to share something about {context.strip()} and hear what you think!",
            "Connects your current week with their perspective.",
            "Current moment",
        )

    ordered = sorted(base_prompts, key=lambda x: 0 if x[0] == mode_focus else 1)

    starters: List[ConversationStarter] = []
    translation_mode = "demo"
    for idx, (cat, en_prompt, why, tag) in enumerate(ordered):
        tr = await translate_text(en_prompt, caller_language, member_lang, settings)
        if tr["mode"] == "live":
            translation_mode = "live"
        starters.append(
            ConversationStarter(
                id=f"st-{idx + 1}",
                category=cat,  # type: ignore[arg-type]
                prompt_caller_language=en_prompt,
                prompt_member_language=tr["translated_text"],
                why_it_helps=why,
                topic_tag=tag,
            )
        )

    return {
        "member_id": member["id"],
        "member_name": member_name,
        "caller_language": caller_language,
        "member_language": member_lang,
        "starters": [s.model_dump() for s in starters],
        "mode": translation_mode,
        "provider": "curated-assistant+sarvam" if translation_mode == "live" else "demo-assistant",
        "note": (
            "Interest-aware prompts translated live via Sarvam AI."
            if translation_mode == "live"
            else "Demo Mode: Personalized conversation prompts tailored from saved family interests."
        ),
    }


async def summarize_memory_with_consent(
    member: dict,
    notes: str,
    transcript: List[dict],
    caller_consent: bool,
    callee_consent: bool,
    settings: Settings,
    memory_type: MemoryType = "general",
) -> dict:
    if not (caller_consent and callee_consent):
        raise ValueError("Explicit consent from both participants is required before generating an AI summary.")

    member_name = member["name"]
    cleaned_notes = notes.strip()
    transcript_lines = [
        f"{item.get('speaker', 'Participant')}: {item.get('original_text', item.get('text', ''))}"
        for item in transcript
        if item.get("original_text") or item.get("text")
    ]
    combined_source = "\n".join(transcript_lines) if transcript_lines else cleaned_notes

    type_instruction = {
        "recipe": 'Also include "structured_data": {"ingredients": [str], "steps": [str]}.',
        "care_note": 'Also include "structured_data": {"action_items": [str], "follow_up_date": str}.',
        "story": 'Also include "structured_data": {"takeaway": str}.',
        "general": 'Also include "structured_data": {}.',
    }[memory_type]

    prompt = (
        f"Summarize this consented family call with {member_name} ({member['relationship']}) "
        f"as memory type '{memory_type}' into a warm 1-2 sentence memory note, a short title (max 7 words), and 3 short tags. "
        f"{type_instruction}\n"
        f"Content:\n{combined_source}\nNotes:\n{cleaned_notes}\n"
        f'Return strict JSON: {{"summary": str, "suggested_title": str, "suggested_tags": [str], "structured_data": object}}'
    )

    if settings.gemini_api_key.strip() and combined_source:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
                    params={"key": settings.gemini_api_key.strip()},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = _parse_json_payload(raw)
                return {
                    "summary": parsed["summary"],
                    "suggested_title": parsed.get("suggested_title", f"Warm catch-up with {member_name}"),
                    "suggested_tags": parsed.get("suggested_tags", ["family", "call-memory"])[:4],
                    "structured_data": parsed.get("structured_data") or _heuristic_structured_data(memory_type, combined_source),
                    "mode": "live",
                    "provider": "gemini-2.0-flash",
                    "note": "Live consented summary generated by Gemini.",
                }
        except Exception as exc:
            logger.warning("Gemini summary failed, trying next provider: %s", exc)

    if settings.has_sarvam_key and combined_source:
        try:
            raw = await sarvam_chat_complete(prompt, settings, max_tokens=600)
            parsed = _parse_json_payload(raw)
            return {
                "summary": parsed["summary"],
                "suggested_title": parsed.get("suggested_title", f"Warm catch-up with {member_name}"),
                "suggested_tags": parsed.get("suggested_tags", ["family", "call-memory"])[:4],
                "structured_data": parsed.get("structured_data") or _heuristic_structured_data(memory_type, combined_source),
                "mode": "live",
                "provider": "sarvam-105b-conversations",
                "note": "Live consented summary generated by Sarvam AI.",
            }
        except Exception as exc:
            logger.warning("Sarvam chat summary failed, using demo summarizer: %s", exc)

    snippet = cleaned_notes or (transcript_lines[0] if transcript_lines else f"Shared a warm catch-up call with {member_name}.")
    if len(snippet) > 150:
        snippet = snippet[:147].rstrip() + "..."
    tags = [t.lower().replace(" ", "-") for t in member.get("interests", [])[:2]] or ["family"]
    tags.append("consented-memory")

    return {
        "summary": f"Warm catch-up with {member_name}: {snippet}",
        "suggested_title": f"Catch-up moment with {member_name}",
        "suggested_tags": tags[:4],
        "structured_data": _heuristic_structured_data(memory_type, combined_source or snippet),
        "mode": "demo",
        "provider": "demo-summarizer",
        "note": "Demo Mode: Short summary created locally only after both participants consented.",
    }
