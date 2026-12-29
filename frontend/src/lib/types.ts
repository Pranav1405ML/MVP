export type LanguageCode =
  | "en-IN"
  | "hi-IN"
  | "ta-IN"
  | "te-IN"
  | "mr-IN"
  | "kn-IN"
  | "bn-IN"
  | "gu-IN";

export type ReminderCadence =
  | "once"
  | "daily"
  | "every_3_days"
  | "weekly"
  | "biweekly"
  | "monthly";

export type ReminderStatus = "upcoming" | "completed" | "dismissed";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  preferred_language: LanguageCode;
  senior_mode: boolean;
  high_contrast: boolean;
  voice_assisted_cues: boolean;
  auto_play_translated_tts: boolean;
  show_festival_reminders: boolean;
  email_notifications: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  user: UserProfile;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  city: string;
  preferred_language: LanguageCode;
}

export interface LoginInput {
  email: string;
  phone: string;
  password: string;
}

export interface FamilyMember {
  id: string;
  user_id: string;
  name: string;
  relationship: string;
  preferred_language: LanguageCode;
  location: string;
  avatar_style: string;
  interests: string[];
  notes: string;
  check_in_frequency_days: number;
  last_contact_at: string | null;
  last_contact_summary: string;
  last_checkin_email_at?: string | null;
  days_since_contact: number;
  checkin_due: boolean;
  phone_hint: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export interface FamilyMemberInput {
  name: string;
  relationship: string;
  preferred_language: LanguageCode;
  location: string;
  avatar_style: string;
  interests: string[];
  notes: string;
  check_in_frequency_days: number;
  last_contact_summary?: string;
  phone_hint?: string;
  email?: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  member_id: string;
  title: string;
  friendly_message: string;
  scheduled_for: string;
  cadence: ReminderCadence;
  status: ReminderStatus;
  member_name?: string | null;
  member_relationship?: string | null;
  member_language?: LanguageCode | null;
  created_at: string;
  updated_at: string;
}

export type MemoryType = "general" | "recipe" | "story" | "care_note";

export interface MemoryMediaItem {
  id: string;
  filename: string;
  url: string;
  content_type: string;
  media_type: "image" | "video" | "audio" | "document";
  size_bytes: number;
}

export interface MemoryReaction {
  user_id: string;
  user_name: string;
  emoji: string;
}

export interface MemoryEntry {
  id: string;
  user_id: string;
  member_id: string;
  member_name?: string | null;
  member_relationship?: string | null;
  title: string;
  notes: string;
  ai_summary?: string | null;
  summary_mode: "none" | "live" | "demo";
  memory_type: MemoryType;
  structured_data: {
    ingredients?: string[];
    steps?: string[];
    action_items?: string[];
    follow_up_date?: string;
    takeaway?: string;
  };
  mood: string;
  tags: string[];
  media: MemoryMediaItem[];
  shared_user_id?: string | null;
  shared_by_name?: string | null;
  shared_with_name?: string | null;
  reactions: MemoryReaction[];
  caller_consent: boolean;
  callee_consent: boolean;
  created_at: string;
}

export interface MemoryLatestResponse {
  latest: MemoryEntry | null;
  throwback: MemoryEntry | null;
}

export interface MemoryListenResponse {
  text_spoken: string;
  language: LanguageCode;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  use_browser_speech_fallback: boolean;
  mode: "live" | "demo";
}

export type FamilyEventType =
  | "birthday"
  | "anniversary"
  | "checkup"
  | "festival"
  | "custom";

export interface FamilyEvent {
  id: string;
  user_id: string;
  member_id?: string | null;
  member_name?: string | null;
  title: string;
  event_date: string;
  event_type: FamilyEventType;
  recurring_yearly: boolean;
  created_at: string;
}

export interface CalendarItem {
  id: string;
  date: string;
  kind: "reminder" | "completed_call" | "event" | "festival";
  title: string;
  subtitle: string;
  member_id?: string | null;
  member_name?: string | null;
  status: string;
  event_type?: string | null;
  is_soon: boolean;
}

export interface CalendarResponse {
  month: string;
  show_festivals: boolean;
  items: CalendarItem[];
  upcoming_events: CalendarItem[];
}

export interface VoicePostcard {
  id: string;
  sender_user_id: string;
  sender_name: string;
  recipient_user_id?: string | null;
  member_id: string;
  reminder_id?: string | null;
  original_text: string;
  translated_text: string;
  source_language: LanguageCode;
  target_language: LanguageCode;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  use_browser_speech_fallback: boolean;
  mode: "live" | "demo";
  is_read: boolean;
  created_at: string;
}

export interface SystemStatus {
  mode: "live" | "demo";
  sarvam_live: boolean;
  llm_live: boolean;
  email_live?: boolean;
  smtp_sender?: string;
  webrtc_signaling: string;
  banner_title: string;
  banner_description: string;
  supported_languages: Array<{ code: LanguageCode; label: string }>;
}

export interface EmailSendResult {
  sent: boolean;
  mode: "live" | "unconfigured" | "skipped" | "error";
  recipient: string;
  note: string;
}

export interface CheckInMemberStatus {
  member_id: string;
  name: string;
  relationship: string;
  days_since_contact: number;
  check_in_frequency_days: number;
  reminder_created: boolean;
}

export interface CheckInRunResult {
  checked_members: number;
  due_members: CheckInMemberStatus[];
  reminders_created: number;
  email_result?: EmailSendResult | null;
}

export interface VoiceTurnResult {
  speaker_role: "caller" | "callee";
  speaker_name: string;
  original_text: string;
  translated_text: string;
  source_language: LanguageCode;
  target_language: LanguageCode;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  use_browser_speech_fallback: boolean;
  mode: "live" | "demo";
  provider: string;
  note: string;
}

export interface ConversationStarter {
  id: string;
  category: "starter" | "silence_breaker" | "gentle_checkin";
  prompt_caller_language: string;
  prompt_member_language: string;
  why_it_helps: string;
  topic_tag: string;
}

export interface AssistantStarterResponse {
  member_id: string;
  member_name: string;
  caller_language: LanguageCode;
  member_language: LanguageCode;
  starters: ConversationStarter[];
  mode: "live" | "demo";
  provider: string;
  note: string;
}

export interface AssistantReferencedMember {
  id: string;
  name: string;
  relationship: string;
}

export interface AssistantAction {
  type: "call" | "memories" | "reminders";
  label: string;
  member_id?: string | null;
  member_name?: string | null;
}

export interface AssistantThread {
  id: string;
  user_id: string;
  title: string;
  focus_member_id?: string | null;
  focus_member_name?: string | null;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

export interface AssistantMessage {
  id: string;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  referenced_members: AssistantReferencedMember[];
  suggested_actions: AssistantAction[];
  created_reminders?: Reminder[];
  mode: "live" | "demo";
  provider: string;
  created_at: string;
}

export interface AssistantThreadDetail {
  thread: AssistantThread;
  messages: AssistantMessage[];
}

export interface AssistantChatResponse {
  thread: AssistantThread;
  user_message: AssistantMessage;
  assistant_message: AssistantMessage;
}

export type CallSessionStatus = "ringing" | "accepted" | "declined" | "ended";
export type ListenMode = "translated" | "original";

export interface CallSession {
  id: string;
  room_id: string;
  member_id: string;
  caller_user_id: string;
  caller_name: string;
  caller_language: LanguageCode;
  callee_user_id?: string | null;
  callee_name: string;
  callee_language: LanguageCode;
  callee_registered: boolean;
  caller_listen_mode: ListenMode;
  callee_listen_mode: ListenMode;
  status: CallSessionStatus;
  created_at: string;
  updated_at: string;
}

export interface CallTurnEvent {
  seq: number;
  call_id: string;
  sender_user_id: string;
  sender_name: string;
  original_text: string;
  translated_text: string;
  source_language: LanguageCode;
  target_language: LanguageCode;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  use_browser_speech_fallback: boolean;
  mode: "live" | "demo";
  attachments: MemoryMediaItem[];
  created_at: string;
}

export interface CallSyncResponse {
  session: CallSession;
  turns: CallTurnEvent[];
}

export type GameType = "scribble" | "guess_word" | "wordle" | "riddler" | "puzzler";
export type GameSessionStatus = "waiting" | "active" | "finished";
export type GameInviteStatus = "pending" | "accepted" | "dismissed" | "declined";

export interface GamePlayerView {
  user_id: string;
  user_name: string;
  preferred_language: LanguageCode;
  score: number;
  joined_at: string;
}

export interface GameInviteView {
  id: string;
  game_id: string;
  member_id: string;
  inviter_user_id: string;
  inviter_name: string;
  invitee_user_id: string;
  invitee_name: string;
  game_type: GameType;
  game_title: string;
  game_status: GameSessionStatus;
  player_count: number;
  status: GameInviteStatus;
  created_at: string;
  updated_at: string;
}

export interface GameSessionView {
  id: string;
  room_id: string;
  game_type: GameType;
  title: string;
  host_user_id: string;
  host_name: string;
  status: GameSessionStatus;
  rounds_total: number;
  current_round: number;
  version: number;
  players: GamePlayerView[];
  invites: GameInviteView[];
  state: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}
