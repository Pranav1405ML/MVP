from __future__ import annotations

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import (
    AssistantAction,
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantMessage,
    AssistantReferencedMember,
    AssistantStarterRequest,
    AssistantStarterResponse,
    AssistantSummarizeRequest,
    AssistantSummarizeResponse,
    AssistantThread,
    AssistantThreadCreate,
    AssistantThreadDetail,
    AssistantThreadUpdate,
    Reminder,
    UserProfile,
)
from ..services.assistant import (
    build_user_family_context,
    generate_conversation_starters,
    generate_family_chat_reply,
    summarize_memory_with_consent,
)
from .family import row_to_member

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


def _row_to_thread(conn, row) -> AssistantThread:
    stats = conn.execute(
        """
        SELECT COUNT(*) AS cnt,
               (SELECT content FROM assistant_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 1) AS last_msg
        FROM assistant_messages
        WHERE thread_id = ?
        """,
        (row["id"], row["id"]),
    ).fetchone()
    focus_name = None
    if row["focus_member_id"]:
        m_row = conn.execute(
            "SELECT name FROM family_members WHERE id = ? AND user_id = ?",
            (row["focus_member_id"], row["user_id"]),
        ).fetchone()
        if m_row:
            focus_name = m_row["name"]
    last_msg = (stats["last_msg"] or "").strip() if stats else ""
    preview = (last_msg[:80].rstrip() + "...") if len(last_msg) > 80 else last_msg
    return AssistantThread(
        id=row["id"],
        user_id=row["user_id"],
        title=row["title"],
        focus_member_id=row["focus_member_id"],
        focus_member_name=focus_name,
        message_count=int(stats["cnt"]) if stats else 0,
        last_message_preview=preview,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_message(row) -> AssistantMessage:
    keys = row.keys() if hasattr(row, "keys") else ()
    raw_rems = row["created_reminders_json"] if "created_reminders_json" in keys else "[]"
    return AssistantMessage(
        id=row["id"],
        thread_id=row["thread_id"],
        role=row["role"],
        content=row["content"],
        referenced_members=[
            AssistantReferencedMember(**m)
            for m in json.loads(row["referenced_members_json"] or "[]")
        ],
        suggested_actions=[
            AssistantAction(**a)
            for a in json.loads(row["suggested_actions_json"] or "[]")
        ],
        created_reminders=[Reminder(**r) for r in json.loads(raw_rems or "[]")],
        mode=row["mode"] if row["mode"] in ("live", "demo") else "demo",
        provider=row["provider"] or "",
        created_at=row["created_at"],
    )


@router.get("/threads", response_model=List[AssistantThread])
def list_threads(
    current_user: UserProfile = Depends(get_current_user),
) -> List[AssistantThread]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM assistant_threads WHERE user_id = ? ORDER BY updated_at DESC",
            (current_user.id,),
        ).fetchall()
        return [_row_to_thread(conn, r) for r in rows]


@router.post("/threads", response_model=AssistantThread, status_code=201)
def create_thread(
    payload: AssistantThreadCreate,
    current_user: UserProfile = Depends(get_current_user),
) -> AssistantThread:
    now = utc_now_iso()
    thread_id = new_id("chat")
    with get_connection() as conn:
        focus_name = None
        if payload.focus_member_id:
            m_row = conn.execute(
                "SELECT id, name FROM family_members WHERE id = ? AND user_id = ?",
                (payload.focus_member_id, current_user.id),
            ).fetchone()
            if m_row is None:
                raise HTTPException(status_code=404, detail="Family member not found")
            focus_name = m_row["name"]

        title = payload.title.strip() or (
            f"About {focus_name}" if focus_name else "New Family Chat"
        )
        conn.execute(
            """
            INSERT INTO assistant_threads (id, user_id, title, focus_member_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (thread_id, current_user.id, title, payload.focus_member_id, now, now),
        )
        row = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ?", (thread_id,)
        ).fetchone()
        return _row_to_thread(conn, row)


@router.get("/threads/{thread_id}", response_model=AssistantThreadDetail)
def get_thread_detail(
    thread_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> AssistantThreadDetail:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ? AND user_id = ?",
            (thread_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Conversation not found")
        msg_rows = conn.execute(
            "SELECT * FROM assistant_messages WHERE thread_id = ? AND user_id = ? ORDER BY created_at ASC",
            (thread_id, current_user.id),
        ).fetchall()
        return AssistantThreadDetail(
            thread=_row_to_thread(conn, row),
            messages=[_row_to_message(m) for m in msg_rows],
        )


@router.put("/threads/{thread_id}", response_model=AssistantThread)
def rename_thread(
    thread_id: str,
    payload: AssistantThreadUpdate,
    current_user: UserProfile = Depends(get_current_user),
) -> AssistantThread:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ? AND user_id = ?",
            (thread_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Conversation not found")
        conn.execute(
            "UPDATE assistant_threads SET title = ?, updated_at = ? WHERE id = ?",
            (payload.title.strip(), utc_now_iso(), thread_id),
        )
        updated = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ?", (thread_id,)
        ).fetchone()
        return _row_to_thread(conn, updated)


@router.delete("/threads/{thread_id}")
def delete_thread(
    thread_id: str,
    current_user: UserProfile = Depends(get_current_user),
) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM assistant_threads WHERE id = ? AND user_id = ?",
            (thread_id, current_user.id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return {"deleted": True, "id": thread_id}


@router.post("/threads/{thread_id}/messages", response_model=AssistantChatResponse, status_code=201)
async def post_thread_message(
    thread_id: str,
    payload: AssistantChatRequest,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AssistantChatResponse:
    cleaned = payload.content.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    with get_connection() as conn:
        thread_row = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ? AND user_id = ?",
            (thread_id, current_user.id),
        ).fetchone()
        if thread_row is None:
            raise HTTPException(status_code=404, detail="Conversation not found")

        prior_rows = conn.execute(
            "SELECT role, content FROM assistant_messages WHERE thread_id = ? AND user_id = ? ORDER BY created_at ASC",
            (thread_id, current_user.id),
        ).fetchall()
        history = [{"role": r["role"], "content": r["content"]} for r in prior_rows]
        context_data = build_user_family_context(
            conn, current_user, focus_member_id=thread_row["focus_member_id"]
        )

        user_now = utc_now_iso()
        user_msg_id = new_id("msg")
        conn.execute(
            """
            INSERT INTO assistant_messages (
                id, thread_id, user_id, role, content, referenced_members_json,
                suggested_actions_json, mode, provider, created_at
            ) VALUES (?, ?, ?, 'user', ?, '[]', '[]', 'live', '', ?)
            """,
            (user_msg_id, thread_id, current_user.id, cleaned, user_now),
        )

        # Auto-title new threads from the user's first prompt
        if thread_row["title"] in ("New Family Chat", "") and not prior_rows:
            auto_title = (cleaned[:48].rstrip() + "...") if len(cleaned) > 48 else cleaned
            conn.execute(
                "UPDATE assistant_threads SET title = ? WHERE id = ?",
                (auto_title, thread_id),
            )

    ai = await generate_family_chat_reply(
        user=current_user,
        message=cleaned,
        history=history,
        context_data=context_data,
        focus_member_id=thread_row["focus_member_id"],
        settings=settings,
    )

    assistant_now = utc_now_iso()
    assistant_msg_id = new_id("msg")
    created_reminders: List[Reminder] = []
    suggested_actions = list(ai["suggested_actions"])

    with get_connection() as conn:
        pending = ai.get("pending_reminder")
        if pending:
            m_row = conn.execute(
                "SELECT id, name, relationship, preferred_language FROM family_members WHERE id = ? AND user_id = ?",
                (pending["member_id"], current_user.id),
            ).fetchone()
            if m_row is not None:
                rem_id = new_id("rem")
                conn.execute(
                    """
                    INSERT INTO reminders (
                        id, user_id, member_id, title, friendly_message, scheduled_for,
                        cadence, status, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming', ?, ?)
                    """,
                    (
                        rem_id,
                        current_user.id,
                        m_row["id"],
                        pending["title"],
                        pending["friendly_message"],
                        pending["scheduled_for"],
                        pending["cadence"],
                        assistant_now,
                        assistant_now,
                    ),
                )
                created_reminders.append(
                    Reminder(
                        id=rem_id,
                        user_id=current_user.id,
                        member_id=m_row["id"],
                        member_name=m_row["name"],
                        member_relationship=m_row["relationship"],
                        member_language=m_row["preferred_language"],
                        title=pending["title"],
                        friendly_message=pending["friendly_message"],
                        scheduled_for=pending["scheduled_for"],
                        cadence=pending["cadence"],
                        status="upcoming",
                        created_at=assistant_now,
                        updated_at=assistant_now,
                    )
                )
                if not any(a.type == "reminders" for a in suggested_actions):
                    suggested_actions.append(
                        AssistantAction(type="reminders", label="Open Planner")
                    )

        conn.execute(
            """
            INSERT INTO assistant_messages (
                id, thread_id, user_id, role, content, referenced_members_json,
                suggested_actions_json, created_reminders_json, mode, provider, created_at
            ) VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                assistant_msg_id,
                thread_id,
                current_user.id,
                ai["reply"],
                json.dumps([m.model_dump() for m in ai["referenced_members"]]),
                json.dumps([a.model_dump() for a in suggested_actions]),
                json.dumps([r.model_dump() for r in created_reminders]),
                ai["mode"],
                ai["provider"],
                assistant_now,
            ),
        )
        conn.execute(
            "UPDATE assistant_threads SET updated_at = ? WHERE id = ?",
            (assistant_now, thread_id),
        )
        u_row = conn.execute(
            "SELECT * FROM assistant_messages WHERE id = ?", (user_msg_id,)
        ).fetchone()
        a_row = conn.execute(
            "SELECT * FROM assistant_messages WHERE id = ?", (assistant_msg_id,)
        ).fetchone()
        t_row = conn.execute(
            "SELECT * FROM assistant_threads WHERE id = ?", (thread_id,)
        ).fetchone()
        return AssistantChatResponse(
            thread=_row_to_thread(conn, t_row),
            user_message=_row_to_message(u_row),
            assistant_message=_row_to_message(a_row),
        )


@router.post("/starters", response_model=AssistantStarterResponse)
async def api_conversation_starters(
    payload: AssistantStarterRequest,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AssistantStarterResponse:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        member_dict = row_to_member(row).model_dump()

    result = await generate_conversation_starters(
        member=member_dict,
        caller_language=payload.caller_language,
        context=payload.context,
        mode_focus=payload.mode_focus,
        settings=settings,
    )
    return AssistantStarterResponse(**result)


@router.post("/summarize", response_model=AssistantSummarizeResponse)
async def api_summarize_memory(
    payload: AssistantSummarizeRequest,
    current_user: UserProfile = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AssistantSummarizeResponse:
    if not (payload.caller_consent and payload.callee_consent):
        raise HTTPException(
            status_code=400,
            detail="Both participants must explicitly consent before generating a memory summary.",
        )

    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM family_members WHERE id = ? AND user_id = ?",
            (payload.member_id, current_user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Family member not found")
        member_dict = row_to_member(row).model_dump()

    result = await summarize_memory_with_consent(
        member=member_dict,
        notes=payload.notes,
        transcript=payload.transcript,
        caller_consent=payload.caller_consent,
        callee_consent=payload.callee_consent,
        settings=settings,
    )
    return AssistantSummarizeResponse(**result)
