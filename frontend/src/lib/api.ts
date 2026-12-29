import {
  AssistantChatResponse,
  AssistantStarterResponse,
  AssistantThread,
  AssistantThreadDetail,
  AuthResponse,
  CalendarResponse,
  CallSession,
  CallSyncResponse,
  CallTurnEvent,
  CheckInRunResult,
  EmailSendResult,
  FamilyEvent,
  FamilyEventType,
  FamilyMember,
  FamilyMemberInput,
  GameInviteView,
  GameSessionView,
  GameType,
  LanguageCode,
  ListenMode,
  LoginInput,
  MemoryEntry,
  MemoryLatestResponse,
  MemoryListenResponse,
  MemoryMediaItem,
  MemoryType,
  RegisterInput,
  Reminder,
  ReminderCadence,
  SystemStatus,
  UserProfile,
  VoicePostcard,
  VoiceTurnResult,
} from "./types";

function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    return "";
  }
  return "http://127.0.0.1:8000";
}

export function getWsBase(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL.replace(/\/$/, "");
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "").replace(
      /^http/i,
      "ws"
    );
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const isLocalHost =
      window.location.port === "3000" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    return isLocalHost
      ? `${proto}://${window.location.hostname}:8000`
      : `${proto}://${window.location.host}`;
  }
  return "ws://localhost:8000";
}

export function resolveMediaUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${getApiBase()}${url}`;
}

export const WS_BASE = getWsBase();

export const TOKEN_STORAGE_KEY = "cfm_access_token";
export const AUTH_UNAUTHORIZED_EVENT = "cfm:unauthorized";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401 && token) {
      setStoredToken(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
      }
    }
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = String(err.detail);
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSystemStatus: () => apiFetch<SystemStatus>("/api/system/status"),

  register: (payload: RegisterInput) =>
    apiFetch<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: LoginInput) =>
    apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMe: () => apiFetch<UserProfile>("/api/auth/me"),

  updateSettings: (
    payload: Partial<
      Pick<
        UserProfile,
        | "name"
        | "city"
        | "preferred_language"
        | "senior_mode"
        | "high_contrast"
        | "voice_assisted_cues"
        | "auto_play_translated_tts"
        | "show_festival_reminders"
        | "email_notifications"
      >
    >
  ) =>
    apiFetch<UserProfile>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  sendTestEmail: () =>
    apiFetch<EmailSendResult>("/api/settings/test-email", {
      method: "POST",
    }),

  listFamily: () => apiFetch<FamilyMember[]>("/api/family"),
  getFamilyMember: (id: string) => apiFetch<FamilyMember>(`/api/family/${id}`),
  createFamilyMember: (payload: FamilyMemberInput) =>
    apiFetch<FamilyMember>("/api/family", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateFamilyMember: (id: string, payload: Partial<FamilyMemberInput>) =>
    apiFetch<FamilyMember>(`/api/family/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  touchFamilyContact: (id: string, summary: string) =>
    apiFetch<FamilyMember>(`/api/family/${id}/touch`, {
      method: "POST",
      body: JSON.stringify({ summary }),
    }),
  deleteFamilyMember: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/family/${id}`, {
      method: "DELETE",
    }),

  listReminders: () => apiFetch<Reminder[]>("/api/reminders"),
  createReminder: (payload: {
    member_id: string;
    title: string;
    friendly_message: string;
    scheduled_for: string;
    cadence: ReminderCadence;
  }) =>
    apiFetch<Reminder>("/api/reminders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  dismissReminder: (id: string) =>
    apiFetch<Reminder>(`/api/reminders/${id}/dismiss`, { method: "POST" }),
  completeReminder: (id: string) =>
    apiFetch<Reminder>(`/api/reminders/${id}/complete`, { method: "POST" }),
  rescheduleReminder: (
    id: string,
    payload: { days_offset?: number; scheduled_for?: string }
  ) =>
    apiFetch<Reminder>(`/api/reminders/${id}/reschedule`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteReminder: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/reminders/${id}`, {
      method: "DELETE",
    }),
  emailReminder: (id: string) =>
    apiFetch<EmailSendResult>(`/api/reminders/${id}/email`, {
      method: "POST",
    }),
  runFamilyCheckIns: () =>
    apiFetch<CheckInRunResult>("/api/reminders/check-ins/run", {
      method: "POST",
    }),

  listCalendar: (month: string) =>
    apiFetch<CalendarResponse>(
      `/api/reminders/calendar?month=${encodeURIComponent(month)}`
    ),
  createFamilyEvent: (payload: {
    member_id?: string | null;
    title: string;
    event_date: string;
    event_type: FamilyEventType;
    recurring_yearly?: boolean;
  }) =>
    apiFetch<FamilyEvent>("/api/reminders/events", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteFamilyEvent: (eventId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/reminders/events/${eventId}`, {
      method: "DELETE",
    }),

  listMemories: (memberId?: string, memoryType?: MemoryType) => {
    const params = new URLSearchParams();
    if (memberId) params.set("member_id", memberId);
    if (memoryType) params.set("memory_type", memoryType);
    const qs = params.toString();
    return apiFetch<MemoryEntry[]>(qs ? `/api/memories?${qs}` : "/api/memories");
  },
  getLatestMemory: (memberId: string) =>
    apiFetch<MemoryLatestResponse>(
      `/api/memories/latest?member_id=${encodeURIComponent(memberId)}`
    ),
  uploadMemoryMedia: (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f, f.name));
    return apiFetch<MemoryMediaItem[]>("/api/memories/media", {
      method: "POST",
      body: form,
    });
  },
  createMemory: (payload: {
    member_id: string;
    title: string;
    notes: string;
    memory_type?: MemoryType;
    structured_data?: Record<string, unknown>;
    mood: string;
    tags: string[];
    media?: MemoryMediaItem[];
    caller_consent: boolean;
    callee_consent: boolean;
    generate_ai_summary: boolean;
    call_transcript?: Array<Record<string, unknown>>;
  }) =>
    apiFetch<MemoryEntry>("/api/memories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  attachMemoryMedia: (memoryId: string, mediaItems: MemoryMediaItem[]) =>
    apiFetch<MemoryEntry>(`/api/memories/${memoryId}/media`, {
      method: "POST",
      body: JSON.stringify(mediaItems),
    }),
  reactToMemory: (memoryId: string, emoji: string) =>
    apiFetch<MemoryEntry>(`/api/memories/${memoryId}/react`, {
      method: "POST",
      body: JSON.stringify({ emoji }),
    }),
  listenToMemory: (memoryId: string) =>
    apiFetch<MemoryListenResponse>(`/api/memories/${memoryId}/listen`, {
      method: "POST",
    }),
  deleteMemory: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/memories/${id}`, {
      method: "DELETE",
    }),

  listPostcards: () => apiFetch<VoicePostcard[]>("/api/postcards"),
  sendPostcard: (payload: {
    member_id: string;
    reminder_id?: string | null;
    text: string;
    source_language?: LanguageCode;
  }) =>
    apiFetch<VoicePostcard>("/api/postcards", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  markPostcardRead: (id: string) =>
    apiFetch<VoicePostcard>(`/api/postcards/${id}/read`, { method: "POST" }),

  voiceTurn: (payload: {
    speaker_role: "caller" | "callee";
    speaker_name: string;
    text: string;
    source_language: LanguageCode;
    target_language: LanguageCode;
    include_tts?: boolean;
  }) =>
    apiFetch<VoiceTurnResult>("/api/voice/turn", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  tts: (payload: { text: string; language: LanguageCode; speaker?: string }) =>
    apiFetch<{
      audio_base64: string | null;
      audio_mime_type: string | null;
      use_browser_speech_fallback: boolean;
      mode: "live" | "demo";
      provider: string;
      note: string;
    }>("/api/voice/tts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  speechToText: (audioBlob: Blob, languageCode: LanguageCode) => {
    const form = new FormData();
    const ext = audioBlob.type.includes("wav")
      ? "wav"
      : audioBlob.type.includes("mp4")
        ? "mp4"
        : "webm";
    form.append("audio", audioBlob, `recording.${ext}`);
    form.append("language_code", languageCode);
    return apiFetch<{
      transcript: string;
      language_code: LanguageCode;
      mode: "live" | "demo";
      provider: string;
      note: string;
    }>("/api/voice/stt", {
      method: "POST",
      body: form,
    });
  },

  getConversationStarters: (payload: {
    member_id: string;
    context?: string;
    mode_focus?: "starter" | "silence_breaker" | "gentle_checkin";
    caller_language: LanguageCode;
  }) =>
    apiFetch<AssistantStarterResponse>("/api/assistant/starters", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listAssistantThreads: () =>
    apiFetch<AssistantThread[]>("/api/assistant/threads"),
  createAssistantThread: (payload: {
    title?: string;
    focus_member_id?: string | null;
  }) =>
    apiFetch<AssistantThread>("/api/assistant/threads", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAssistantThread: (threadId: string) =>
    apiFetch<AssistantThreadDetail>(`/api/assistant/threads/${threadId}`),
  renameAssistantThread: (threadId: string, title: string) =>
    apiFetch<AssistantThread>(`/api/assistant/threads/${threadId}`, {
      method: "PUT",
      body: JSON.stringify({ title }),
    }),
  deleteAssistantThread: (threadId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(
      `/api/assistant/threads/${threadId}`,
      { method: "DELETE" }
    ),
  sendAssistantMessage: (threadId: string, content: string) =>
    apiFetch<AssistantChatResponse>(
      `/api/assistant/threads/${threadId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({ content }),
      }
    ),

  startCall: (memberId: string) =>
    apiFetch<CallSession>("/api/calls/start", {
      method: "POST",
      body: JSON.stringify({ member_id: memberId }),
    }),
  getIncomingCall: () => apiFetch<CallSession | null>("/api/calls/incoming"),
  getCall: (callId: string) => apiFetch<CallSession>(`/api/calls/${callId}`),
  acceptCall: (callId: string) =>
    apiFetch<CallSession>(`/api/calls/${callId}/accept`, { method: "POST" }),
  declineCall: (callId: string) =>
    apiFetch<CallSession>(`/api/calls/${callId}/decline`, { method: "POST" }),
  endCall: (callId: string) =>
    apiFetch<CallSession>(`/api/calls/${callId}/end`, { method: "POST" }),
  updateCallLanguage: (callId: string, language: LanguageCode) =>
    apiFetch<CallSession>(`/api/calls/${callId}/language`, {
      method: "PUT",
      body: JSON.stringify({ language }),
    }),
  updateCallListenMode: (callId: string, listenMode: ListenMode) =>
    apiFetch<CallSession>(`/api/calls/${callId}/listen-mode`, {
      method: "PUT",
      body: JSON.stringify({ listen_mode: listenMode }),
    }),
  uploadCallAttachments: (callId: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f, f.name));
    return apiFetch<MemoryMediaItem[]>(`/api/calls/${callId}/attachments`, {
      method: "POST",
      body: form,
    });
  },
  sendCallTurn: (
    callId: string,
    payload: {
      text?: string;
      attachments?: MemoryMediaItem[];
      source_language?: LanguageCode;
      target_language?: LanguageCode;
    }
  ) =>
    apiFetch<CallTurnEvent>(`/api/calls/${callId}/turn`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  syncCall: (callId: string, afterSeq: number) =>
    apiFetch<CallSyncResponse>(`/api/calls/${callId}/sync?after_seq=${afterSeq}`),
  pushCallAudio: (callId: string, audioBase64: string, mimeType = "audio/wav") =>
    apiFetch<{ seq: number }>(`/api/calls/${callId}/audio`, {
      method: "POST",
      body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType }),
    }),
  pullCallAudio: (callId: string, afterSeq: number) =>
    apiFetch<{
      latest_seq: number;
      chunks: Array<{
        seq: number;
        sender_user_id: string;
        audio_base64: string;
        mime_type: string;
      }>;
    }>(`/api/calls/${callId}/audio?after_seq=${afterSeq}`),

  listGames: () => apiFetch<GameSessionView[]>("/api/games"),
  listPendingGameInvites: () =>
    apiFetch<GameInviteView[]>("/api/games/invites/pending"),
  listGameInvites: () => apiFetch<GameInviteView[]>("/api/games/invites"),
  createGame: (payload: {
    game_type: GameType;
    member_ids: string[];
    rounds_total?: number;
    title?: string;
  }) =>
    apiFetch<GameSessionView>("/api/games", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getGame: (gameId: string) => apiFetch<GameSessionView>(`/api/games/${gameId}`),
  syncGame: (gameId: string) =>
    apiFetch<GameSessionView>(`/api/games/${gameId}/sync`),
  joinGame: (gameId: string) =>
    apiFetch<GameSessionView>(`/api/games/${gameId}/join`, { method: "POST" }),
  dismissGameInvite: (inviteId: string) =>
    apiFetch<GameInviteView>(`/api/games/invites/${inviteId}/dismiss`, {
      method: "POST",
    }),
  declineGameInvite: (inviteId: string) =>
    apiFetch<GameInviteView>(`/api/games/invites/${inviteId}/decline`, {
      method: "POST",
    }),
  startGame: (gameId: string) =>
    apiFetch<GameSessionView>(`/api/games/${gameId}/start`, { method: "POST" }),
  performGameAction: (
    gameId: string,
    action: string,
    payload: Record<string, unknown> = {}
  ) =>
    apiFetch<GameSessionView>(`/api/games/${gameId}/action`, {
      method: "POST",
      body: JSON.stringify({ action, payload }),
    }),
  restartGame: (
    gameId: string,
    payload: { game_type?: GameType; rounds_total?: number }
  ) =>
    apiFetch<GameSessionView>(`/api/games/${gameId}/restart`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
