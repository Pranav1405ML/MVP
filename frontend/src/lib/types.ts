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

export interface MemoryMediaItem {
  id: string;
  filename: string;
  url: string;
  content_type: string;
  media_type: "image" | "video" | "audio";
  size_bytes: number;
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
  mood: string;
  tags: string[];
  media: MemoryMediaItem[];
  caller_consent: boolean;
  callee_consent: boolean;
  created_at: string;
}

export interface SystemStatus {
  mode: "live" | "demo";
  sarvam_live: boolean;
  llm_live: boolean;
  webrtc_signaling: string;
  banner_title: string;
  banner_description: string;
  supported_languages: Array<{ code: LanguageCode; label: string }>;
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

export type CallSessionStatus = "ringing" | "accepted" | "declined" | "ended";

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
  created_at: string;
}

export interface CallSyncResponse {
  session: CallSession;
  turns: CallTurnEvent[];
}
