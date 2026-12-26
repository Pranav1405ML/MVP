from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


LanguageCode = Literal[
    "en-IN",
    "hi-IN",
    "ta-IN",
    "te-IN",
    "mr-IN",
    "kn-IN",
    "bn-IN",
    "gu-IN",
]


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    email: str = Field(..., min_length=4, max_length=120)
    phone: str = Field(..., min_length=10, max_length=25)
    password: str = Field(..., min_length=6, max_length=128)
    city: str = Field(default="", max_length=80)
    preferred_language: LanguageCode = "en-IN"


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=120)
    phone: str = Field(..., min_length=10, max_length=25)
    password: str = Field(..., min_length=1, max_length=128)


class UserProfile(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    city: str
    preferred_language: LanguageCode
    senior_mode: bool
    high_contrast: bool
    voice_assisted_cues: bool
    auto_play_translated_tts: bool
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserProfile


class UserSettingsUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    city: Optional[str] = Field(default=None, max_length=80)
    preferred_language: Optional[LanguageCode] = None
    senior_mode: Optional[bool] = None
    high_contrast: Optional[bool] = None
    voice_assisted_cues: Optional[bool] = None
    auto_play_translated_tts: Optional[bool] = None


class FamilyMemberBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    relationship: str = Field(..., min_length=1, max_length=60)
    preferred_language: LanguageCode = "hi-IN"
    location: str = Field(default="", max_length=100)
    avatar_style: str = Field(default="warm-mom", max_length=40)
    interests: List[str] = Field(default_factory=list)
    notes: str = Field(default="", max_length=500)
    check_in_frequency_days: int = Field(default=3, ge=1, le=90)
    last_contact_at: Optional[str] = None
    last_contact_summary: str = Field(default="", max_length=240)
    phone_hint: str = Field(default="", max_length=40)
    email: str = Field(default="", max_length=120)


class FamilyMemberCreate(FamilyMemberBase):
    pass


class FamilyMemberUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    relationship: Optional[str] = Field(default=None, min_length=1, max_length=60)
    preferred_language: Optional[LanguageCode] = None
    location: Optional[str] = Field(default=None, max_length=100)
    avatar_style: Optional[str] = Field(default=None, max_length=40)
    interests: Optional[List[str]] = None
    notes: Optional[str] = Field(default=None, max_length=500)
    check_in_frequency_days: Optional[int] = Field(default=None, ge=1, le=90)
    last_contact_at: Optional[str] = None
    last_contact_summary: Optional[str] = Field(default=None, max_length=240)
    phone_hint: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=120)


class FamilyMember(FamilyMemberBase):
    id: str
    user_id: str
    created_at: str
    updated_at: str


ReminderCadence = Literal["once", "daily", "every_3_days", "weekly", "biweekly", "monthly"]
ReminderStatus = Literal["upcoming", "completed", "dismissed"]


class ReminderBase(BaseModel):
    member_id: str
    title: str = Field(..., min_length=1, max_length=140)
    friendly_message: str = Field(default="", max_length=280)
    scheduled_for: str
    cadence: ReminderCadence = "every_3_days"
    status: ReminderStatus = "upcoming"


class ReminderCreate(ReminderBase):
    pass


class ReminderUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=140)
    friendly_message: Optional[str] = Field(default=None, max_length=280)
    scheduled_for: Optional[str] = None
    cadence: Optional[ReminderCadence] = None
    status: Optional[ReminderStatus] = None


class ReminderRescheduleRequest(BaseModel):
    scheduled_for: Optional[str] = None
    days_offset: Optional[int] = Field(default=None, ge=1, le=60)


class Reminder(ReminderBase):
    id: str
    user_id: str
    member_name: Optional[str] = None
    member_relationship: Optional[str] = None
    member_language: Optional[str] = None
    created_at: str
    updated_at: str


class MemoryMediaItem(BaseModel):
    id: str
    filename: str
    url: str
    content_type: str
    media_type: Literal["image", "video", "audio"]
    size_bytes: int = Field(ge=0)


class MemoryEntryCreate(BaseModel):
    member_id: str
    title: str = Field(..., min_length=1, max_length=140)
    notes: str = Field(..., min_length=1, max_length=2000)
    mood: str = Field(default="warm", max_length=40)
    tags: List[str] = Field(default_factory=list)
    media: List[MemoryMediaItem] = Field(default_factory=list)
    caller_consent: bool = False
    callee_consent: bool = False
    generate_ai_summary: bool = False
    call_transcript: List[dict] = Field(default_factory=list)


class MemoryEntry(BaseModel):
    id: str
    user_id: str
    member_id: str
    member_name: Optional[str] = None
    member_relationship: Optional[str] = None
    title: str
    notes: str
    ai_summary: Optional[str] = None
    summary_mode: Literal["none", "live", "demo"] = "none"
    mood: str
    tags: List[str]
    media: List[MemoryMediaItem] = Field(default_factory=list)
    caller_consent: bool
    callee_consent: bool
    created_at: str


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    source_language: LanguageCode
    target_language: LanguageCode


class TranslateResponse(BaseModel):
    source_text: str
    translated_text: str
    source_language: LanguageCode
    target_language: LanguageCode
    mode: Literal["live", "demo"]
    provider: str
    note: str


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    language: LanguageCode = "hi-IN"
    speaker: str = "priya"


class TTSResponse(BaseModel):
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    use_browser_speech_fallback: bool = True
    mode: Literal["live", "demo"]
    provider: str
    note: str


class VoiceTurnRequest(BaseModel):
    speaker_role: Literal["caller", "callee"] = "caller"
    speaker_name: str = ""
    text: str = Field(..., min_length=1, max_length=1500)
    source_language: LanguageCode
    target_language: LanguageCode
    include_tts: bool = True


class VoiceTurnResponse(BaseModel):
    speaker_role: Literal["caller", "callee"]
    speaker_name: str
    original_text: str
    translated_text: str
    source_language: LanguageCode
    target_language: LanguageCode
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    use_browser_speech_fallback: bool = True
    mode: Literal["live", "demo"]
    provider: str
    note: str


class AssistantStarterRequest(BaseModel):
    member_id: str
    context: str = Field(default="", max_length=300)
    mode_focus: Literal["starter", "silence_breaker", "gentle_checkin"] = "starter"
    caller_language: LanguageCode = "en-IN"


class ConversationStarter(BaseModel):
    id: str
    category: Literal["starter", "silence_breaker", "gentle_checkin"]
    prompt_caller_language: str
    prompt_member_language: str
    why_it_helps: str
    topic_tag: str


class AssistantStarterResponse(BaseModel):
    member_id: str
    member_name: str
    caller_language: LanguageCode
    member_language: LanguageCode
    starters: List[ConversationStarter]
    mode: Literal["live", "demo"]
    provider: str
    note: str


class AssistantSummarizeRequest(BaseModel):
    member_id: str
    notes: str = Field(default="", max_length=2000)
    transcript: List[dict] = Field(default_factory=list)
    caller_consent: bool = False
    callee_consent: bool = False


class AssistantSummarizeResponse(BaseModel):
    summary: str
    suggested_title: str
    suggested_tags: List[str]
    mode: Literal["live", "demo"]
    provider: str
    note: str


CallSessionStatus = Literal["ringing", "accepted", "declined", "ended"]


class CallStartRequest(BaseModel):
    member_id: str


class CallSession(BaseModel):
    id: str
    room_id: str
    member_id: str
    caller_user_id: str
    caller_name: str
    caller_language: LanguageCode
    callee_user_id: Optional[str] = None
    callee_name: str
    callee_language: LanguageCode
    callee_registered: bool = False
    status: CallSessionStatus
    created_at: str
    updated_at: str


class CallLanguageUpdate(BaseModel):
    language: LanguageCode


class CallTurnSubmitRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    source_language: Optional[LanguageCode] = None
    target_language: Optional[LanguageCode] = None


class CallTurnEvent(BaseModel):
    seq: int
    call_id: str
    sender_user_id: str
    sender_name: str
    original_text: str
    translated_text: str
    source_language: LanguageCode
    target_language: LanguageCode
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    use_browser_speech_fallback: bool = True
    mode: Literal["live", "demo"]
    created_at: str


class CallSyncResponse(BaseModel):
    session: CallSession
    turns: List[CallTurnEvent]
