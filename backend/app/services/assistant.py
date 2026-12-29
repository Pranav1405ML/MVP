from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ..config import Settings
from ..models import (
    AssistantAction,
    AssistantReferencedMember,
    ConversationStarter,
    LanguageCode,
    MemoryType,
    UserProfile,
)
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


def build_user_family_context(
    conn,
    user: UserProfile,
    focus_member_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Assemble strictly user-authorized cross-family context for the assistant."""
    member_rows = conn.execute(
        "SELECT * FROM family_members WHERE user_id = ? ORDER BY created_at DESC",
        (user.id,),
    ).fetchall()
    members: List[Dict[str, Any]] = []
    member_by_id: Dict[str, Dict[str, Any]] = {}
    for row in member_rows:
        days = _days_since(row["last_contact_at"] or row["created_at"])
        freq = int(row["check_in_frequency_days"] or 3)
        item = {
            "id": row["id"],
            "name": row["name"],
            "relationship": row["relationship"],
            "preferred_language": row["preferred_language"],
            "interests": json.loads(row["interests_json"] or "[]"),
            "notes": row["notes"] or "",
            "last_contact_summary": row["last_contact_summary"] or "",
            "days_since_contact": days if days is not None else 0,
            "check_in_frequency_days": freq,
            "checkin_due": (days or 0) >= freq,
        }
        members.append(item)
        member_by_id[item["id"]] = item

    memory_rows = conn.execute(
        """
        SELECT mem.id, mem.member_id, COALESCE(fm.name, 'Family') AS member_name,
               mem.title, mem.memory_type, mem.notes, mem.ai_summary,
               mem.structured_data_json, mem.created_at
        FROM memories mem
        LEFT JOIN family_members fm ON fm.id = mem.member_id
        WHERE mem.user_id = ? OR mem.shared_user_id = ?
        ORDER BY mem.created_at DESC
        LIMIT 15
        """,
        (user.id, user.id),
    ).fetchall()
    memories: List[Dict[str, Any]] = []
    for r in memory_rows:
        memories.append(
            {
                "id": r["id"],
                "member_id": r["member_id"],
                "member_name": r["member_name"],
                "title": r["title"],
                "memory_type": r["memory_type"] or "general",
                "summary": (r["ai_summary"] or r["notes"] or "").strip(),
                "structured_data": json.loads(r["structured_data_json"] or "{}"),
                "created_at": r["created_at"][:10],
            }
        )

    reminder_rows = conn.execute(
        """
        SELECT r.id, r.member_id, r.title, r.friendly_message, r.scheduled_for, r.cadence,
               m.name AS member_name
        FROM reminders r
        LEFT JOIN family_members m ON m.id = r.member_id
        WHERE r.user_id = ? AND r.status = 'upcoming'
        ORDER BY r.scheduled_for ASC
        LIMIT 12
        """,
        (user.id,),
    ).fetchall()
    reminders = [
        {
            "id": r["id"],
            "member_id": r["member_id"],
            "member_name": r["member_name"] or "",
            "title": r["title"],
            "message": r["friendly_message"],
            "scheduled_for": r["scheduled_for"][:16],
            "cadence": r["cadence"],
        }
        for r in reminder_rows
    ]

    event_rows = conn.execute(
        """
        SELECT e.id, e.member_id, e.title, e.event_date, e.event_type, m.name AS member_name
        FROM family_events e
        LEFT JOIN family_members m ON m.id = e.member_id
        WHERE e.user_id = ?
        ORDER BY e.event_date ASC
        LIMIT 12
        """,
        (user.id,),
    ).fetchall()
    events = [
        {
            "id": e["id"],
            "member_id": e["member_id"],
            "member_name": e["member_name"] or "",
            "title": e["title"],
            "event_date": e["event_date"],
            "event_type": e["event_type"],
        }
        for e in event_rows
    ]

    postcard_rows = conn.execute(
        """
        SELECT vp.sender_name, COALESCE(fm.name, 'Family') AS recipient_name,
               vp.original_text, vp.translated_text, vp.created_at
        FROM voice_postcards vp
        LEFT JOIN family_members fm ON fm.id = vp.member_id
        WHERE vp.sender_user_id = ? OR vp.recipient_user_id = ?
        ORDER BY vp.created_at DESC
        LIMIT 6
        """,
        (user.id, user.id),
    ).fetchall()
    postcards = [
        {
            "sender": p["sender_name"],
            "recipient": p["recipient_name"],
            "text": p["original_text"],
            "date": p["created_at"][:10],
        }
        for p in postcard_rows
    ]

    lines = [
        f"USER: {user.name} (City: {user.city or 'Not specified'}, Language: {LANGUAGE_LABELS.get(user.preferred_language, user.preferred_language)})"
    ]
    if focus_member_id and focus_member_id in member_by_id:
        fm = member_by_id[focus_member_id]
        lines.append(f"THREAD FOCUS: Focused around {fm['name']} ({fm['relationship']}), but you still have full context across all family members below.")

    if members:
        lines.append("\nFAMILY MEMBERS:")
        for m in members:
            due_flag = " [CHECK-IN DUE]" if m["checkin_due"] else ""
            lines.append(
                f"- {m['name']} ({m['relationship']}) | Lang: {LANGUAGE_LABELS.get(m['preferred_language'], m['preferred_language'])} | "
                f"Last spoke: {m['days_since_contact']}d ago (target every {m['check_in_frequency_days']}d){due_flag} | "
                f"Interests: {', '.join(m['interests']) or 'None'} | Notes: {m['notes'] or 'None'} | Last talk: {m['last_contact_summary'] or 'None'}"
            )
    else:
        lines.append("\nFAMILY MEMBERS: None added yet.")

    if memories:
        lines.append("\nCONSENTED SHARED MEMORIES:")
        for mem in memories:
            extra = f" | Details: {json.dumps(mem['structured_data'], ensure_ascii=False)}" if mem["structured_data"] else ""
            lines.append(
                f"- [{mem['memory_type']}] {mem['title']} ({mem['member_name']}, {mem['created_at']}): {mem['summary']}{extra}"
            )

    if reminders:
        lines.append("\nUPCOMING CALL REMINDERS:")
        for rem in reminders:
            lines.append(
                f"- {rem['title']} ({rem['member_name']}) on {rem['scheduled_for']} [{rem['cadence']}]: {rem['message']}"
            )

    if events:
        lines.append("\nFAMILY CALENDAR EVENTS:")
        for ev in events:
            who = f" ({ev['member_name']})" if ev["member_name"] else ""
            lines.append(f"- {ev['event_date']}: {ev['title']}{who} [{ev['event_type']}]")

    if postcards:
        lines.append("\nRECENT VOICE POSTCARDS:")
        for pc in postcards:
            lines.append(f"- {pc['date']} {pc['sender']} -> {pc['recipient']}: {pc['text']}")

    return {
        "context_text": "\n".join(lines),
        "members": members,
        "memories": memories,
        "reminders": reminders,
        "events": events,
        "postcards": postcards,
    }


def _resolve_references_and_actions(
    members: List[Dict[str, Any]],
    referenced_names: List[str],
    user_message: str,
    reply_text: str,
    suggest_action: str,
    focus_member_id: Optional[str],
) -> Tuple[List[AssistantReferencedMember], List[AssistantAction]]:
    combined_lower = f"{user_message}\n{reply_text}".lower()
    ref_names_lower = {n.strip().lower() for n in referenced_names if n.strip()}

    matched_members: List[Dict[str, Any]] = []
    for m in members:
        m_name_l = m["name"].strip().lower()
        m_rel_l = m["relationship"].strip().lower()
        if (
            m["id"] == focus_member_id
            or m_name_l in ref_names_lower
            or (m_name_l and m_name_l in combined_lower)
            or (m_rel_l and len(m_rel_l) >= 3 and re.search(rf"\b{re.escape(m_rel_l)}\b", combined_lower))
        ):
            matched_members.append(m)

    referenced = [
        AssistantReferencedMember(id=m["id"], name=m["name"], relationship=m["relationship"])
        for m in matched_members[:4]
    ]
    actions: List[AssistantAction] = []
    for m in matched_members[:2]:
        actions.append(
            AssistantAction(
                type="call",
                label=f"Call {m['name']}",
                member_id=m["id"],
                member_name=m["name"],
            )
        )
    if suggest_action == "memories" or any(k in combined_lower for k in ("memory", "memories", "recipe", "care", "scrapbook", "story")):
        actions.append(AssistantAction(type="memories", label="Open Scrapbook"))
    if suggest_action == "reminders" or any(k in combined_lower for k in ("reminder", "calendar", "birthday", "anniversary", "checkup", "schedule", "overdue", "due")):
        actions.append(AssistantAction(type="reminders", label="Open Planner"))
    return referenced, actions


VALID_REMINDER_CADENCES = {
    "once",
    "daily",
    "every_3_days",
    "weekly",
    "biweekly",
    "monthly",
}

_REMINDER_INTENT_RE = re.compile(
    r"\b(remind\s+me|set\s+(?:a\s+)?reminder|create\s+(?:a\s+)?reminder|add\s+(?:a\s+)?reminder|schedule\s+(?:a\s+)?(?:call|reminder))\b",
    re.IGNORECASE,
)


def _extract_schedule_from_text(text: str) -> Tuple[str, str]:
    now = datetime.now()
    lower = text.lower()

    cadence = "once"
    if re.search(r"\b(daily|every\s+day)\b", lower):
        cadence = "daily"
    elif re.search(r"\bevery\s+(?:3|three|few)\s+days?\b", lower):
        cadence = "every_3_days"
    elif re.search(r"\b(biweekly|every\s+(?:2|two)\s+weeks?)\b", lower):
        cadence = "biweekly"
    elif re.search(
        r"\b(weekly|every\s+week|every\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b",
        lower,
    ):
        cadence = "weekly"
    elif re.search(r"\b(monthly|every\s+month)\b", lower):
        cadence = "monthly"

    hours_match = re.search(r"\bin\s+(\d+)\s+hours?\b", lower)
    if hours_match:
        target = now + timedelta(hours=max(1, min(72, int(hours_match.group(1)))))
        return target.replace(second=0, microsecond=0).isoformat(), cadence

    target_date = now.date()
    explicit_date_set = False

    iso_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", lower)
    days_match = re.search(r"\bin\s+(\d+)\s+days?\b", lower)
    if iso_match:
        try:
            target_date = datetime.strptime(iso_match.group(1), "%Y-%m-%d").date()
            explicit_date_set = True
        except ValueError:
            pass
    elif "tomorrow" in lower:
        target_date = target_date + timedelta(days=1)
        explicit_date_set = True
    elif days_match:
        target_date = target_date + timedelta(days=max(1, min(90, int(days_match.group(1)))))
        explicit_date_set = True
    elif "next week" in lower:
        target_date = target_date + timedelta(days=7)
        explicit_date_set = True
    else:
        weekdays = [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday",
        ]
        for idx, wd in enumerate(weekdays):
            if re.search(rf"\b{wd}\b", lower):
                delta_days = (idx - target_date.weekday()) % 7
                if delta_days == 0:
                    delta_days = 7
                target_date = target_date + timedelta(days=delta_days)
                explicit_date_set = True
                break

    hour, minute = 18, 0
    explicit_time_set = False
    time_12_match = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", lower)
    time_24_match = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", lower)
    if time_12_match:
        h = int(time_12_match.group(1))
        m = int(time_12_match.group(2) or 0)
        ampm = time_12_match.group(3)
        if ampm == "pm" and h < 12:
            h += 12
        elif ampm == "am" and h == 12:
            h = 0
        if 0 <= h <= 23 and 0 <= m <= 59:
            hour, minute = h, m
            explicit_time_set = True
    elif time_24_match:
        hour = int(time_24_match.group(1))
        minute = int(time_24_match.group(2))
        explicit_time_set = True
    elif "morning" in lower:
        hour, minute = 9, 0
        explicit_time_set = True
    elif "afternoon" in lower:
        hour, minute = 14, 0
        explicit_time_set = True
    elif "evening" in lower or "tonight" in lower:
        hour, minute = 19, 0
        explicit_time_set = True

    scheduled = datetime(target_date.year, target_date.month, target_date.day, hour, minute)
    if not explicit_date_set and not explicit_time_set:
        scheduled = (now + timedelta(days=1)).replace(hour=18, minute=0, second=0, microsecond=0)
    elif not explicit_date_set and scheduled <= now:
        scheduled = scheduled + timedelta(days=1)
    return scheduled.isoformat(), cadence


def _match_member_for_reminder(
    members: List[Dict[str, Any]],
    candidate_name: str,
    user_message: str,
    history: List[Dict[str, str]],
    focus_member_id: Optional[str],
) -> Optional[Dict[str, Any]]:
    cand_l = candidate_name.strip().lower()
    if cand_l:
        for m in members:
            if m["name"].strip().lower() == cand_l or m["relationship"].strip().lower() == cand_l:
                return m
        for m in members:
            if cand_l in m["name"].strip().lower():
                return m

    msg_l = user_message.lower()
    for m in members:
        if m["name"].strip().lower() in msg_l or re.search(
            rf"\b{re.escape(m['relationship'].strip().lower())}\b", msg_l
        ):
            return m

    if focus_member_id:
        fm = next((m for m in members if m["id"] == focus_member_id), None)
        if fm:
            return fm

    for turn in reversed(history[-6:]):
        t_l = turn.get("content", "").lower()
        for m in members:
            if m["name"].strip().lower() in t_l or re.search(
                rf"\b{re.escape(m['relationship'].strip().lower())}\b", t_l
            ):
                return m

    if len(members) == 1:
        return members[0]
    return None


def _normalize_reminder_spec(
    raw_spec: Any,
    members: List[Dict[str, Any]],
    user_message: str,
    history: List[Dict[str, str]],
    focus_member_id: Optional[str],
) -> Optional[Dict[str, str]]:
    if not isinstance(raw_spec, dict) or not members:
        return None
    member = _match_member_for_reminder(
        members=members,
        candidate_name=str(raw_spec.get("member_name") or ""),
        user_message=user_message,
        history=history,
        focus_member_id=focus_member_id,
    )
    if not member:
        return None

    fallback_dt, fallback_cadence = _extract_schedule_from_text(user_message)
    cadence = str(raw_spec.get("cadence") or "").strip().lower()
    if cadence not in VALID_REMINDER_CADENCES:
        cadence = fallback_cadence

    raw_dt = str(raw_spec.get("scheduled_for") or "").strip()
    scheduled_for = fallback_dt
    if raw_dt:
        try:
            parsed_dt = datetime.fromisoformat(raw_dt.replace("Z", "+00:00"))
            scheduled_for = parsed_dt.replace(tzinfo=None, second=0, microsecond=0).isoformat()
        except ValueError:
            scheduled_for = fallback_dt

    title = str(raw_spec.get("title") or "").strip() or f"Call {member['name']}"
    friendly = (
        str(raw_spec.get("friendly_message") or "").strip()
        or f"Time to check in with {member['name']} ({member['relationship']})."
    )
    return {
        "member_id": member["id"],
        "member_name": member["name"],
        "title": title[:140],
        "friendly_message": friendly[:280],
        "scheduled_for": scheduled_for,
        "cadence": cadence,
    }


def _build_demo_family_chat_reply(
    user: UserProfile,
    message: str,
    history: List[Dict[str, str]],
    context_data: Dict[str, Any],
    focus_member_id: Optional[str],
) -> Dict[str, Any]:
    members: List[Dict[str, Any]] = context_data["members"]
    memories: List[Dict[str, Any]] = context_data["memories"]
    reminders: List[Dict[str, Any]] = context_data["reminders"]
    events: List[Dict[str, Any]] = context_data["events"]
    msg_l = message.lower()

    focus_member = next((m for m in members if m["id"] == focus_member_id), None)
    mentioned = [
        m for m in members
        if m["name"].lower() in msg_l or re.search(rf"\b{re.escape(m['relationship'].lower())}\b", msg_l)
    ]
    target_members = mentioned or ([focus_member] if focus_member else [])

    if not members:
        return {
            "reply": (
                f"Hi {user.name}! Your family circle is empty right now, so I don't have saved family profiles or memories yet. "
                "Add a loved one first, and I can track check-ins, create reminders, and share call ideas across your whole family."
            ),
            "referenced_member_names": [],
            "suggest_action": "none",
            "create_reminder": None,
        }

    if _REMINDER_INTENT_RE.search(message):
        matched_member = _match_member_for_reminder(
            members=members,
            candidate_name="",
            user_message=message,
            history=history,
            focus_member_id=focus_member_id,
        )
        if not matched_member:
            names = ", ".join(f"{m['name']} ({m['relationship']})" for m in members[:5])
            return {
                "reply": f"Which family member should I set this reminder for? Your saved circle has: {names}.",
                "referenced_member_names": [],
                "suggest_action": "reminders",
                "create_reminder": None,
            }
        scheduled_for, cadence = _extract_schedule_from_text(message)
        pretty_dt = datetime.fromisoformat(scheduled_for).strftime("%a %d %b at %I:%M %p")
        title = f"Call {matched_member['name']}"
        cadence_label = cadence.replace("_", " ")
        return {
            "reply": (
                f"Done! I created a reminder to call {matched_member['name']} ({matched_member['relationship']}) "
                f"on {pretty_dt} ({cadence_label})."
            ),
            "referenced_member_names": [matched_member["name"]],
            "suggest_action": "reminders",
            "create_reminder": {
                "member_name": matched_member["name"],
                "title": title,
                "friendly_message": f"Reminder from Assistant: check in with {matched_member['name']}.",
                "scheduled_for": scheduled_for,
                "cadence": cadence,
            },
        }

    if any(k in msg_l for k in ("who", "overdue", "due", "call today", "haven't called", "havent called", "check-in", "checkin")):
        due = [m for m in members if m["checkin_due"]]
        if due:
            due_lines = [
                f"• {m['name']} ({m['relationship']}): last spoke {m['days_since_contact']}d ago (prefers {LANGUAGE_LABELS.get(m['preferred_language'], m['preferred_language'])})."
                for m in due[:4]
            ]
            return {
                "reply": "Based on your family circle, these loved ones are due for a check-in:\n" + "\n".join(due_lines),
                "referenced_member_names": [m["name"] for m in due[:3]],
                "suggest_action": "reminders",
                "create_reminder": None,
            }
        recent = sorted(members, key=lambda m: m["days_since_contact"], reverse=True)
        return {
            "reply": (
                f"Everyone in your family circle is up to date! If you still want to catch up, "
                f"{recent[0]['name']} ({recent[0]['relationship']}) was last contacted {recent[0]['days_since_contact']} days ago."
            ),
            "referenced_member_names": [recent[0]["name"]],
            "suggest_action": "call",
            "create_reminder": None,
        }

    if any(k in msg_l for k in ("memory", "memories", "recipe", "care", "health", "doctor", "note", "story")):
        pool = memories
        if target_members:
            ids = {m["id"] for m in target_members}
            names = {m["name"].lower() for m in target_members}
            filtered = [mem for mem in memories if mem["member_id"] in ids or mem["member_name"].lower() in names]
            if filtered:
                pool = filtered
        if pool:
            lines = [
                f"• [{mem['memory_type']}] {mem['title']} ({mem['member_name']}): {mem['summary']}"
                for mem in pool[:4]
            ]
            return {
                "reply": "Here is what I found in your consented family memories:\n" + "\n".join(lines),
                "referenced_member_names": list({mem["member_name"] for mem in pool[:3]}),
                "suggest_action": "memories",
                "create_reminder": None,
            }
        return {
            "reply": "I don't see any saved consented memories matching that yet. After your next call, save a consented memory (Story, Recipe, or Care Note) and I'll remember it here.",
            "referenced_member_names": [m["name"] for m in target_members],
            "suggest_action": "memories",
            "create_reminder": None,
        }

    if any(k in msg_l for k in ("birthday", "event", "calendar", "reminder", "upcoming", "schedule", "festival")):
        parts: List[str] = []
        if events:
            parts.append("Upcoming events:\n" + "\n".join(f"• {e['event_date']}: {e['title']}" for e in events[:4]))
        if reminders:
            parts.append("Upcoming call reminders:\n" + "\n".join(f"• {r['title']} ({r['member_name']}): {r['scheduled_for']}" for r in reminders[:4]))
        if parts:
            return {
                "reply": "\n\n".join(parts),
                "referenced_member_names": [r["member_name"] for r in reminders[:2] if r["member_name"]],
                "suggest_action": "reminders",
                "create_reminder": None,
            }
        return {
            "reply": "You don't have any upcoming calendar events or call reminders scheduled yet.",
            "referenced_member_names": [],
            "suggest_action": "reminders",
            "create_reminder": None,
        }

    # General cross-family synthesis grounded in actual stored data
    summary_parts = []
    for m in (target_members or members[:4]):
        mem_for_m = [mem for mem in memories if mem["member_id"] == m["id"] or mem["member_name"].lower() == m["name"].lower()]
        latest_mem_note = f" Latest memory: '{mem_for_m[0]['title']}'." if mem_for_m else ""
        interests = ", ".join(m["interests"]) if m["interests"] else "family updates"
        summary_parts.append(
            f"• {m['name']} ({m['relationship']}, {LANGUAGE_LABELS.get(m['preferred_language'], m['preferred_language'])}) — "
            f"last spoke {m['days_since_contact']}d ago; enjoys {interests}.{latest_mem_note}"
        )
    return {
        "reply": (
            f"Here's the latest context across your family circle:\n"
            + "\n".join(summary_parts)
            + "\n\nAsk me to set a call reminder, summarize memories, or suggest call topics."
        ),
        "referenced_member_names": [m["name"] for m in (target_members or members[:2])],
        "suggest_action": "call",
        "create_reminder": None,
    }


async def generate_family_chat_reply(
    user: UserProfile,
    message: str,
    history: List[Dict[str, str]],
    context_data: Dict[str, Any],
    focus_member_id: Optional[str],
    settings: Settings,
) -> Dict[str, Any]:
    """Generate a personalized multi-turn assistant response grounded across all family members."""
    context_text = context_data["context_text"]
    members = context_data["members"]
    user_lang_label = LANGUAGE_LABELS.get(user.preferred_language, user.preferred_language)
    now_local = datetime.now().strftime("%Y-%m-%d %H:%M (%A)")

    system_prompt = (
        "You are Famili Assistant, a warm, perceptive personal family assistant inside the Famili app. "
        f"Current local date and time: {now_local}. "
        "You have context across ALL of this user's added family members, consented shared memories (stories, recipes, care notes), upcoming reminders, calendar events, and voice postcards. "
        "Answer helpfully, concisely, and warmly while keeping real human connection at the center. "
        "Never invent facts not present in the provided family context; if something is not recorded, say so clearly. "
        "If and ONLY if the user explicitly asks you to create, set, add, or schedule a reminder, set \"create_reminder\" to an object with: "
        "{\"member_name\": exact member name from FAMILY MEMBERS, \"title\": short title, \"friendly_message\": warm short note, "
        "\"scheduled_for\": ISO datetime YYYY-MM-DDTHH:MM:00, \"cadence\": one of \"once\", \"daily\", \"every_3_days\", \"weekly\", \"biweekly\", \"monthly\"}. "
        "Otherwise set \"create_reminder\" to null. "
        f"Reply in the language the user writes in (defaulting to {user_lang_label} if unclear). "
        'Return strict JSON with keys: "reply" (string), "referenced_member_names" (list of exact family member names mentioned or relevant), '
        '"suggest_action" (one of "call", "memories", "reminders", "none"), "create_reminder" (object or null).'
    )

    history_turns = history[-10:]
    user_turn_prompt = (
        f"FAMILY CONTEXT (strictly private to {user.name}):\n{context_text}\n\n"
        f"USER QUESTION:\n{message}"
    )

    if settings.gemini_api_key.strip():
        try:
            transcript_block = "\n".join(
                f"{'User' if h['role'] == 'user' else 'Assistant'}: {h['content']}"
                for h in history_turns
            )
            full_prompt = (
                f"{system_prompt}\n\n"
                + (f"RECENT CHAT HISTORY:\n{transcript_block}\n\n" if transcript_block else "")
                + user_turn_prompt
            )
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
                    params={"key": settings.gemini_api_key.strip()},
                    json={
                        "contents": [{"parts": [{"text": full_prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = _parse_json_payload(raw)
                reply_text = str(parsed.get("reply") or "").strip()
                if reply_text:
                    pending_reminder = _normalize_reminder_spec(
                        parsed.get("create_reminder"),
                        members=members,
                        user_message=message,
                        history=history_turns,
                        focus_member_id=focus_member_id,
                    )
                    suggest_action = str(parsed.get("suggest_action") or "none")
                    if pending_reminder:
                        suggest_action = "reminders"
                    refs, actions = _resolve_references_and_actions(
                        members=members,
                        referenced_names=parsed.get("referenced_member_names") or [],
                        user_message=message,
                        reply_text=reply_text,
                        suggest_action=suggest_action,
                        focus_member_id=focus_member_id,
                    )
                    return {
                        "reply": reply_text,
                        "referenced_members": refs,
                        "suggested_actions": actions,
                        "pending_reminder": pending_reminder,
                        "mode": "live",
                        "provider": "gemini-2.0-flash",
                    }
        except Exception as exc:
            logger.warning("Gemini family chat failed, trying next provider: %s", exc)

    if settings.has_sarvam_key:
        try:
            chat_messages: List[Dict[str, str]] = [
                {
                    "role": "system",
                    "content": f"{system_prompt}\n\nFAMILY CONTEXT (strictly private to {user.name}):\n{context_text}",
                }
            ]
            for h in history_turns:
                chat_messages.append({"role": h["role"], "content": h["content"]})
            chat_messages.append({"role": "user", "content": message})

            raw = await sarvam_chat_complete(
                prompt=message,
                settings=settings,
                system_prompt=system_prompt,
                max_tokens=1024,
                temperature=0.45,
                messages=chat_messages,
            )
            parsed = _parse_json_payload(raw)
            reply_text = str(parsed.get("reply") or "").strip()
            if reply_text:
                pending_reminder = _normalize_reminder_spec(
                    parsed.get("create_reminder"),
                    members=members,
                    user_message=message,
                    history=history_turns,
                    focus_member_id=focus_member_id,
                )
                suggest_action = str(parsed.get("suggest_action") or "none")
                if pending_reminder:
                    suggest_action = "reminders"
                refs, actions = _resolve_references_and_actions(
                    members=members,
                    referenced_names=parsed.get("referenced_member_names") or [],
                    user_message=message,
                    reply_text=reply_text,
                    suggest_action=suggest_action,
                    focus_member_id=focus_member_id,
                )
                return {
                    "reply": reply_text,
                    "referenced_members": refs,
                    "suggested_actions": actions,
                    "pending_reminder": pending_reminder,
                    "mode": "live",
                    "provider": "sarvam-105b-conversations",
                }
        except Exception as exc:
            logger.warning("Sarvam family chat failed, using grounded fallback: %s", exc)

    demo = _build_demo_family_chat_reply(
        user, message, history_turns, context_data, focus_member_id
    )
    pending_reminder = _normalize_reminder_spec(
        demo.get("create_reminder"),
        members=members,
        user_message=message,
        history=history_turns,
        focus_member_id=focus_member_id,
    )
    refs, actions = _resolve_references_and_actions(
        members=members,
        referenced_names=demo["referenced_member_names"],
        user_message=message,
        reply_text=demo["reply"],
        suggest_action=demo["suggest_action"],
        focus_member_id=focus_member_id,
    )
    return {
        "reply": demo["reply"],
        "referenced_members": refs,
        "suggested_actions": actions,
        "pending_reminder": pending_reminder,
        "mode": "demo",
        "provider": "demo-family-assistant",
    }
