from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..database import get_connection
from ..models import (
    AssistantStarterRequest,
    AssistantStarterResponse,
    AssistantSummarizeRequest,
    AssistantSummarizeResponse,
    UserProfile,
)
from ..services.assistant import (
    generate_conversation_starters,
    summarize_memory_with_consent,
)
from .family import row_to_member

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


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
