from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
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
    show_festival_reminders: bool = True
    email_notifications: bool = True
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
    show_festival_reminders: Optional[bool] = None
    email_notifications: Optional[bool] = None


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
    days_since_contact: int = 0
    checkin_due: bool = False
    last_checkin_email_at: Optional[str] = None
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


MemoryType = Literal["general", "recipe", "story", "care_note"]


class MemoryMediaItem(BaseModel):
    id: str
    filename: str
    url: str
    content_type: str
    media_type: Literal["image", "video", "audio", "document"]
    size_bytes: int = Field(ge=0)


class MemoryReaction(BaseModel):
    user_id: str
    user_name: str
    emoji: str


class MemoryReactionRequest(BaseModel):
    emoji: str = Field(..., min_length=1, max_length=16)


class MemoryEntryCreate(BaseModel):
    member_id: str
    title: str = Field(..., min_length=1, max_length=140)
    notes: str = Field(..., min_length=1, max_length=2000)
    memory_type: MemoryType = "general"
    structured_data: Dict[str, Any] = Field(default_factory=dict)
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
    memory_type: MemoryType = "general"
    structured_data: Dict[str, Any] = Field(default_factory=dict)
    mood: str
    tags: List[str]
    media: List[MemoryMediaItem] = Field(default_factory=list)
    shared_user_id: Optional[str] = None
    shared_by_name: Optional[str] = None
    shared_with_name: Optional[str] = None
    reactions: List[MemoryReaction] = Field(default_factory=list)
    caller_consent: bool
    callee_consent: bool
    created_at: str


class MemoryLatestResponse(BaseModel):
    latest: Optional[MemoryEntry] = None
    throwback: Optional[MemoryEntry] = None


class MemoryListenResponse(BaseModel):
    text_spoken: str
    language: LanguageCode
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    use_browser_speech_fallback: bool = True
    mode: Literal["live", "demo"]


FamilyEventType = Literal["birthday", "anniversary", "checkup", "festival", "custom"]


class FamilyEventCreate(BaseModel):
    member_id: Optional[str] = None
    title: str = Field(..., min_length=1, max_length=140)
    event_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    event_type: FamilyEventType = "custom"
    recurring_yearly: bool = True


class FamilyEvent(FamilyEventCreate):
    id: str
    user_id: str
    member_name: Optional[str] = None
    created_at: str


class CalendarItem(BaseModel):
    id: str
    date: str
    kind: Literal["reminder", "completed_call", "event", "festival"]
    title: str
    subtitle: str = ""
    member_id: Optional[str] = None
    member_name: Optional[str] = None
    status: str = ""
    event_type: Optional[str] = None
    is_soon: bool = False


class CalendarResponse(BaseModel):
    month: str
    show_festivals: bool
    items: List[CalendarItem]
    upcoming_events: List[CalendarItem]


class VoicePostcardCreate(BaseModel):
    member_id: str
    reminder_id: Optional[str] = None
    text: str = Field(..., min_length=1, max_length=600)
    source_language: Optional[LanguageCode] = None


class VoicePostcard(BaseModel):
    id: str
    sender_user_id: str
    sender_name: str
    recipient_user_id: Optional[str] = None
    member_id: str
    reminder_id: Optional[str] = None
    original_text: str
    translated_text: str
    source_language: LanguageCode
    target_language: LanguageCode
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    use_browser_speech_fallback: bool = True
    mode: Literal["live", "demo"]
    is_read: bool
    created_at: str


class EmailSendResult(BaseModel):
    sent: bool
    mode: Literal["live", "unconfigured", "skipped", "error"]
    recipient: str
    note: str


class CheckInMemberStatus(BaseModel):
    member_id: str
    name: str
    relationship: str
    days_since_contact: int
    check_in_frequency_days: int
    reminder_created: bool = False


class CheckInRunResult(BaseModel):
    checked_members: int
    due_members: List[CheckInMemberStatus]
    reminders_created: int
    email_result: Optional[EmailSendResult] = None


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


class AssistantReferencedMember(BaseModel):
    id: str
    name: str
    relationship: str


class AssistantAction(BaseModel):
    type: Literal["call", "memories", "reminders"]
    label: str
    member_id: Optional[str] = None
    member_name: Optional[str] = None


class AssistantThreadCreate(BaseModel):
    title: str = Field(default="", max_length=120)
    focus_member_id: Optional[str] = None


class AssistantThreadUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)


class AssistantThread(BaseModel):
    id: str
    user_id: str
    title: str
    focus_member_id: Optional[str] = None
    focus_member_name: Optional[str] = None
    message_count: int = 0
    last_message_preview: str = ""
    created_at: str
    updated_at: str


class AssistantMessage(BaseModel):
    id: str
    thread_id: str
    role: Literal["user", "assistant"]
    content: str
    referenced_members: List[AssistantReferencedMember] = Field(default_factory=list)
    suggested_actions: List[AssistantAction] = Field(default_factory=list)
    created_reminders: List[Reminder] = Field(default_factory=list)
    mode: Literal["live", "demo"] = "demo"
    provider: str = ""
    created_at: str


class AssistantThreadDetail(BaseModel):
    thread: AssistantThread
    messages: List[AssistantMessage]


class AssistantChatRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=3000)


class AssistantChatResponse(BaseModel):
    thread: AssistantThread
    user_message: AssistantMessage
    assistant_message: AssistantMessage


CallSessionStatus = Literal["ringing", "accepted", "declined", "ended"]


ListenMode = Literal["translated", "original"]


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
    caller_listen_mode: ListenMode = "translated"
    callee_listen_mode: ListenMode = "translated"
    status: CallSessionStatus
    created_at: str
    updated_at: str


class CallLanguageUpdate(BaseModel):
    language: LanguageCode


class CallListenModeUpdate(BaseModel):
    listen_mode: ListenMode


class CallTurnSubmitRequest(BaseModel):
    text: str = Field(default="", max_length=1500)
    attachments: List[MemoryMediaItem] = Field(default_factory=list)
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
    attachments: List[MemoryMediaItem] = Field(default_factory=list)
    created_at: str


class CallSyncResponse(BaseModel):
    session: CallSession
    turns: List[CallTurnEvent]


class CallAudioChunkRequest(BaseModel):
    audio_base64: str = Field(..., min_length=1, max_length=350000)
    mime_type: str = Field(default="audio/wav", max_length=64)


class CallAudioChunk(BaseModel):
    seq: int
    sender_user_id: str
    audio_base64: str
    mime_type: str


class CallAudioPollResponse(BaseModel):
    latest_seq: int
    chunks: List[CallAudioChunk]


GameType = Literal["scribble", "guess_word", "wordle", "riddler", "puzzler"]
GameSessionStatus = Literal["waiting", "active", "finished"]
GameInviteStatus = Literal["pending", "accepted", "dismissed", "declined"]


class GameCreateRequest(BaseModel):
    game_type: GameType
    member_ids: List[str] = Field(default_factory=list, max_length=12)
    rounds_total: int = Field(default=3, ge=1, le=8)
    title: str = Field(default="", max_length=80)


class GamePlayerView(BaseModel):
    user_id: str
    user_name: str
    preferred_language: LanguageCode = "en-IN"
    score: int = 0
    joined_at: str


class GameInviteView(BaseModel):
    id: str
    game_id: str
    member_id: str
    inviter_user_id: str
    inviter_name: str
    invitee_user_id: str
    invitee_name: str
    game_type: GameType
    game_title: str = ""
    game_status: GameSessionStatus = "waiting"
    player_count: int = 1
    status: GameInviteStatus
    created_at: str
    updated_at: str


class GameSessionView(BaseModel):
    id: str
    room_id: str
    game_type: GameType
    title: str
    host_user_id: str
    host_name: str
    status: GameSessionStatus
    rounds_total: int
    current_round: int
    version: int
    players: List[GamePlayerView] = Field(default_factory=list)
    invites: List[GameInviteView] = Field(default_factory=list)
    state: Dict[str, Any] = Field(default_factory=dict)
    created_at: str
    updated_at: str


class GameActionRequest(BaseModel):
    action: str = Field(..., min_length=1, max_length=40)
    payload: Dict[str, Any] = Field(default_factory=dict)


class GameRestartRequest(BaseModel):
    game_type: Optional[GameType] = None
    rounds_total: int = Field(default=3, ge=1, le=8)
