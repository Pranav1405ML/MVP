"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BookHeart,
  Check,
  Edit3,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { getLanguageMeta } from "@/lib/languages";
import { playBase64AudioOrBrowser, speakWithBrowser } from "@/lib/speech";
import {
  AssistantMessage,
  AssistantThread,
  ConversationStarter,
  FamilyMember,
} from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { ModeBadge } from "@/components/ModeBadge";

const QUICK_CHIPS = [
  "Who haven't I called recently?",
  "Remind me to call Mom tomorrow at 7pm",
  "Summarize our care notes and saved recipes",
  "Any upcoming birthdays, events, or reminders?",
];

export default function AssistantPage() {
  const { user, systemStatus } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [tab, setTab] = useState<"chat" | "prompts">("chat");
  const [members, setMembers] = useState<FamilyMember[]>([]);

  // ChatGPT-style threads & messages
  const [threads, setThreads] = useState<AssistantThread[]>([]);
  const [activeThread, setActiveThread] = useState<AssistantThread | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [newFocusMemberId, setNewFocusMemberId] = useState<string>("");
  const [chatError, setChatError] = useState<string | null>(null);
  const [mobileThreadsOpen, setMobileThreadsOpen] = useState(false);

  // Thread inline rename
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState("");

  // Voice input + TTS playback
  const [recording, setRecording] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Quick Call Prompts tab state (preserved)
  const [selectedId, setSelectedId] = useState<string>("");
  const [contextText, setContextText] = useState("");
  const [focus, setFocus] = useState<
    "starter" | "silence_breaker" | "gentle_checkin"
  >("starter");
  const [starters, setStarters] = useState<ConversationStarter[]>([]);
  const [promptsMode, setPromptsMode] = useState<"live" | "demo">("demo");
  const [loadingPrompts, setLoadingPrompts] = useState(false);

  const loadThread = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    setChatError(null);
    try {
      const detail = await api.getAssistantThread(threadId);
      setActiveThread(detail.thread);
      setMessages(detail.messages);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not load conversation."
      );
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([api.listFamily(), api.listAssistantThreads()])
      .then(async ([famList, threadList]) => {
        if (cancelled) return;
        setMembers(famList);
        if (famList.length > 0) setSelectedId(famList[0].id);
        setThreads(threadList);
        if (threadList.length > 0) {
          await loadThread(threadList[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError(
            err instanceof Error ? err.message : "Could not load assistant."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingThreads(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, loadThread]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const handleNewThread = async (focusId?: string) => {
    setChatError(null);
    try {
      const created = await api.createAssistantThread({
        title: "",
        focus_member_id: focusId || newFocusMemberId || null,
      });
      setThreads((prev) => [created, ...prev]);
      setActiveThread(created);
      setMessages([]);
      setMobileThreadsOpen(false);
      return created;
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not start new chat."
      );
      return null;
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || sending || !user) return;
    if (!textOverride) setDraft("");
    setSending(true);
    setChatError(null);

    try {
      let targetThread = activeThread;
      if (!targetThread) {
        targetThread = await handleNewThread();
        if (!targetThread) return;
      }

      const res = await api.sendAssistantMessage(targetThread.id, content);
      setActiveThread(res.thread);
      setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      setThreads((prev) => {
        const rest = prev.filter((t) => t.id !== res.thread.id);
        return [res.thread, ...rest];
      });
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Failed to get response."
      );
      if (!textOverride) setDraft(content);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await api.deleteAssistantThread(threadId);
      const remaining = threads.filter((t) => t.id !== threadId);
      setThreads(remaining);
      if (activeThread?.id === threadId) {
        if (remaining.length > 0) {
          await loadThread(remaining[0].id);
        } else {
          setActiveThread(null);
          setMessages([]);
        }
      }
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not delete chat."
      );
    }
  };

  const handleSaveRename = async (threadId: string) => {
    const trimmed = editingTitleText.trim();
    if (!trimmed) {
      setEditingTitleId(null);
      return;
    }
    try {
      const updated = await api.renameAssistantThread(threadId, trimmed);
      setThreads((prev) => prev.map((t) => (t.id === threadId ? updated : t)));
      if (activeThread?.id === threadId) setActiveThread(updated);
    } catch {
      // ignore
    } finally {
      setEditingTitleId(null);
    }
  };

  const handleListenText = useCallback(
    async (
      id: string,
      text: string,
      lang: FamilyMember["preferred_language"]
    ) => {
      setPlayingId(id);
      try {
        const tts = await api.tts({ text: text.slice(0, 500), language: lang });
        await playBase64AudioOrBrowser({
          audioBase64: tts.audio_base64,
          mimeType: tts.audio_mime_type,
          text,
          language: lang,
          useBrowserFallback: tts.use_browser_speech_fallback,
          waitForEnd: true,
        });
      } catch {
        await speakWithBrowser(text, lang, true);
      } finally {
        setPlayingId(null);
      }
    },
    []
  );

  const toggleVoiceInput = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setChatError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        try {
          const stt = await api.speechToText(
            blob,
            user?.preferred_language || "en-IN"
          );
          if (stt.transcript) {
            setDraft((prev) => (prev ? `${prev} ${stt.transcript}` : stt.transcript));
          }
        } catch (err) {
          setChatError(
            err instanceof Error ? err.message : "Voice transcription failed."
          );
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setChatError("Microphone unavailable on this browser.");
    }
  };

  // Quick Call Prompts loader
  const generateStarters = useCallback(async () => {
    if (!selectedId || !user) return;
    setLoadingPrompts(true);
    try {
      const res = await api.getConversationStarters({
        member_id: selectedId,
        context: contextText,
        mode_focus: focus,
        caller_language: user.preferred_language,
      });
      setStarters(res.starters);
      setPromptsMode(res.mode);
    } finally {
      setLoadingPrompts(false);
    }
  }, [selectedId, contextText, focus, user]);

  useEffect(() => {
    if (tab !== "prompts" || !selectedId || !user) return;
    let cancelled = false;
    api
      .getConversationStarters({
        member_id: selectedId,
        context: contextText,
        mode_focus: focus,
        caller_language: user.preferred_language,
      })
      .then((res) => {
        if (cancelled) return;
        setStarters(res.starters);
        setPromptsMode(res.mode);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedId, focus, user?.preferred_language]);

  const activeMember = members.find((m) => m.id === selectedId);
  const memberLangMeta = getLanguageMeta(activeMember?.preferred_language);
  const activeMode =
    messages[messages.length - 1]?.mode ?? systemStatus?.mode ?? "demo";

  return (
    <div className="space-y-5 animate-warm-fade-up">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--fm-pink-ink)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--fm-pink-deep)]" />
            Private Personal Space • Cross-Family Context
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
            Family Assistant
          </h1>
          <p className="text-sm text-[var(--fm-muted)]">
            Your private chats across all family members, shared memories, and upcoming reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full bg-[var(--fm-cream-2)] border border-[var(--fm-border)] p-1">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                tab === "chat"
                  ? "bg-[var(--fm-forest)] text-[var(--fm-cream)] shadow-xs"
                  : "text-[var(--fm-ink-2)]"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Family Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("prompts")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                tab === "prompts"
                  ? "bg-[var(--fm-coral)] text-white shadow-xs"
                  : "text-[var(--fm-ink-2)]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Call Prompts
            </button>
          </div>
          <ModeBadge
            mode={tab === "chat" ? activeMode : promptsMode}
            compact
          />
        </div>
      </div>

      {tab === "chat" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Mobile Threads Toggle */}
          <div className="lg:hidden flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileThreadsOpen((o) => !o)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--fm-paper)] border border-[var(--fm-border)] text-xs font-bold cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[var(--fm-coral)]" />
              {mobileThreadsOpen ? "Hide Conversations" : `Conversations (${threads.length})`}
            </button>
            <button
              type="button"
              onClick={() => void handleNewThread()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--fm-coral)] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>

          {/* Left Sidebar: Saved Personal Conversations */}
          <aside
            className={`lg:col-span-4 rounded-[24px] bg-[var(--fm-paper)] border-2 border-[var(--fm-border)] p-4 space-y-3 shadow-[var(--shadow-card)] ${
              mobileThreadsOpen ? "block" : "hidden lg:block"
            }`}
          >
            <button
              type="button"
              onClick={() => void handleNewThread()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[16px] bg-[var(--fm-coral)] hover:bg-[var(--fm-coral-hover)] text-white font-bold py-2.5 px-4 text-sm cursor-pointer shadow-[var(--shadow-coral)]"
            >
              <Plus className="w-4 h-4" />
              New Family Chat
            </button>

            {members.length > 0 && (
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-[var(--fm-muted)] shrink-0" />
                <select
                  value={newFocusMemberId}
                  onChange={(e) => setNewFocusMemberId(e.target.value)}
                  className="flex-1 rounded-[12px] border border-[var(--fm-border)] bg-[var(--fm-cream)] px-2.5 py-1.5 text-xs font-semibold"
                  title="Optional member focus for next new chat"
                >
                  <option value="">New chat focus: Whole Family</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      Focus: {m.name} ({m.relationship})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-0.5">
              {loadingThreads ? (
                <div className="h-24 rounded-[14px] bg-[var(--fm-cream-2)] animate-pulse" />
              ) : threads.length === 0 ? (
                <div className="rounded-[14px] bg-[var(--fm-cream)] border border-dashed border-[var(--fm-border)] p-4 text-center text-xs text-[var(--fm-muted)]">
                  No saved chats yet. Start typing or pick a prompt!
                </div>
              ) : (
                threads.map((t) => {
                  const isActive = activeThread?.id === t.id;
                  const isEditing = editingTitleId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`group rounded-[16px] border p-3 transition-all ${
                        isActive
                          ? "bg-[var(--fm-peach)]/70 border-[var(--fm-coral-border)]"
                          : "bg-[var(--fm-cream)] border-[var(--fm-border)] hover:bg-[var(--fm-cream-2)]"
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingTitleText}
                            onChange={(e) => setEditingTitleText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleSaveRename(t.id);
                              if (e.key === "Escape") setEditingTitleId(null);
                            }}
                            autoFocus
                            className="flex-1 rounded-[8px] border border-[var(--fm-border)] bg-white px-2 py-1 text-xs font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveRename(t.id)}
                            className="p-1 text-[var(--fm-forest)] cursor-pointer"
                            title="Save title"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTitleId(null)}
                            className="p-1 text-[var(--fm-muted)] cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void loadThread(t.id);
                              setMobileThreadsOpen(false);
                            }}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="font-bold text-xs text-[var(--fm-ink)] truncate">
                              {t.title}
                            </div>
                            <div className="text-[11px] text-[var(--fm-muted)] truncate mt-0.5">
                              {t.focus_member_name
                                ? `${t.focus_member_name} • `
                                : ""}
                              {t.last_message_preview ||
                                `${t.message_count} messages`}
                            </div>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTitleId(t.id);
                                setEditingTitleText(t.title);
                              }}
                              className="p-1 rounded-md hover:bg-white/70 text-[var(--fm-muted)] cursor-pointer"
                              title="Rename conversation"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteThread(t.id)}
                              className="p-1 rounded-md hover:bg-white/70 text-[var(--fm-coral-deep)] cursor-pointer"
                              title="Delete conversation"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Chat Interface */}
          <section className="lg:col-span-8 rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-border)] shadow-[var(--shadow-card)] flex flex-col min-h-[540px] max-h-[76vh]">
            {/* Chat Header */}
            <div className="px-5 py-3.5 border-b border-[var(--fm-border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--fm-cream)]/60 rounded-t-[26px]">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base text-[var(--fm-ink)] truncate">
                  {activeThread ? activeThread.title : "New Family Chat"}
                </h2>
                <p className="text-[11px] font-semibold text-[var(--fm-forest)]">
                  Knows context from {members.length} family{" "}
                  {members.length === 1 ? "member" : "members"}, shared memories &amp; planner • Private to {user?.name}
                </p>
              </div>
              {activeThread?.focus_member_name && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--fm-lavender)] text-[var(--fm-lavender-ink)]">
                  Focus: {activeThread.focus_member_name}
                </span>
              )}
            </div>

            {chatError && (
              <div className="mx-5 mt-3 rounded-[12px] bg-[var(--fm-peach)] border border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] px-3.5 py-2 text-xs font-semibold">
                {chatError}
              </div>
            )}

            {/* Message History */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {loadingMessages ? (
                <div className="space-y-3">
                  <div className="h-14 w-2/3 rounded-[18px] bg-[var(--fm-cream-2)] animate-pulse" />
                  <div className="h-24 w-4/5 rounded-[18px] bg-[var(--fm-peach)]/50 animate-pulse" />
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-5">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--fm-peach)] text-[var(--fm-coral-deep)] flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <h3 className="font-display text-xl font-bold text-[var(--fm-ink)]">
                      Ask anything about your family circle
                    </h3>
                    <p className="text-xs text-[var(--fm-muted)]">
                      I remember everyone&apos;s languages, interests, overdue check-ins, consented recipes, care notes, and upcoming family dates.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void handleSendMessage(chip)}
                        className="text-left rounded-[16px] border border-[var(--fm-border)] bg-[var(--fm-cream)] hover:bg-[var(--fm-peach)]/50 px-3.5 py-2.5 text-xs font-semibold text-[var(--fm-ink)] cursor-pointer transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-[20px] px-4 py-3 space-y-2.5 border ${
                          isUser
                            ? "bg-[var(--fm-forest)] text-[var(--fm-cream)] border-[var(--fm-forest)]"
                            : "bg-[var(--fm-cream)] text-[var(--fm-ink)] border-[var(--fm-border)]"
                        }`}
                      >
                        <p
                          className={`whitespace-pre-line leading-relaxed ${
                            senior ? "text-base" : "text-sm"
                          }`}
                        >
                          {msg.content}
                        </p>

                        {!isUser &&
                          msg.created_reminders &&
                          msg.created_reminders.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {msg.created_reminders.map((rem) => (
                                <Link
                                  key={rem.id}
                                  href="/reminders"
                                  className="flex items-center justify-between gap-2 rounded-[12px] bg-[var(--fm-sage-soft)] border border-[var(--fm-leaf-border)] px-3 py-2 text-xs text-[var(--fm-sage-ink)] font-bold"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Check className="w-3.5 h-3.5" />
                                    Reminder saved: {rem.title} (
                                    {rem.cadence.replace(/_/g, " ")})
                                  </span>
                                  <span className="text-[11px] underline shrink-0">
                                    Planner
                                  </span>
                                </Link>
                              ))}
                            </div>
                          )}

                        {!isUser && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {msg.referenced_members.map((rm) => (
                              <span
                                key={rm.id}
                                className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--fm-lavender-soft)] text-[var(--fm-lavender-ink)]"
                              >
                                {rm.name} ({rm.relationship})
                              </span>
                            ))}

                            {msg.suggested_actions.map((act, idx) =>
                              act.type === "call" && act.member_id ? (
                                <Link
                                  key={`${act.type}-${idx}`}
                                  href={`/call/${act.member_id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--fm-coral)] text-white text-[11px] font-bold"
                                >
                                  <PhoneCall className="w-3 h-3" />
                                  {act.label}
                                </Link>
                              ) : act.type === "memories" ? (
                                <Link
                                  key={`${act.type}-${idx}`}
                                  href="/memories"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[var(--fm-border)] text-[11px] font-bold text-[var(--fm-ink)]"
                                >
                                  <BookHeart className="w-3 h-3 text-[var(--fm-lavender-deep)]" />
                                  {act.label}
                                </Link>
                              ) : (
                                <Link
                                  key={`${act.type}-${idx}`}
                                  href="/reminders"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[var(--fm-border)] text-[11px] font-bold text-[var(--fm-ink)]"
                                >
                                  <Bell className="w-3 h-3 text-[var(--fm-sun-ink)]" />
                                  {act.label}
                                </Link>
                              )
                            )}

                            <button
                              type="button"
                              disabled={playingId === msg.id}
                              onClick={() =>
                                void handleListenText(
                                  msg.id,
                                  msg.content,
                                  user?.preferred_language || "en-IN"
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[var(--fm-border)] text-[11px] font-bold text-[var(--fm-ink-2)] cursor-pointer disabled:opacity-60"
                            >
                              <Volume2 className="w-3 h-3" />
                              {playingId === msg.id ? "Playing..." : "Listen"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-[18px] bg-[var(--fm-cream)] border border-[var(--fm-border)] px-4 py-3 text-xs font-semibold text-[var(--fm-muted)] animate-pulse">
                    Thinking with your family context...
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
              className="p-4 border-t border-[var(--fm-border)] flex items-end gap-2 bg-[var(--fm-cream)]/40 rounded-b-[26px]"
            >
              <button
                type="button"
                onClick={() => void toggleVoiceInput()}
                className={`p-3 rounded-[16px] border cursor-pointer shrink-0 ${
                  recording
                    ? "bg-[var(--fm-coral-deep)] text-white border-[var(--fm-coral-deep)] animate-pulse"
                    : "bg-white border-[var(--fm-border)] text-[var(--fm-ink-2)]"
                }`}
                title={recording ? "Stop voice input" : "Speak question"}
              >
                {recording ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder="Ask across all family members, memories, recipes, or upcoming calls..."
                className="flex-1 resize-none rounded-[16px] border border-[var(--fm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]"
              />

              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center gap-1.5 rounded-[16px] bg-[var(--fm-coral)] hover:bg-[var(--fm-coral-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </section>
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-[24px] bg-[var(--fm-paper)] border border-[var(--fm-border)] p-10 text-center space-y-3">
          <p className="font-semibold">
            Add a family member first to generate conversation topics.
          </p>
          <Link
            href="/family/new"
            className="inline-block px-5 py-2.5 rounded-full bg-[var(--fm-coral)] text-white text-sm font-bold"
          >
            Add Loved One
          </Link>
        </div>
      ) : (
        <>
          <div className="rounded-[20px] bg-[var(--fm-paper)] border border-[var(--fm-border)] p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Family Member</label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-[12px] border border-[var(--fm-border)] bg-white px-3.5 py-2.5 text-sm font-semibold"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({getLanguageMeta(m.preferred_language).name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Topic Type</label>
              <select
                value={focus}
                onChange={(e) =>
                  setFocus(
                    e.target.value as
                      | "starter"
                      | "silence_breaker"
                      | "gentle_checkin"
                  )
                }
                className="w-full rounded-[12px] border border-[var(--fm-border)] bg-white px-3.5 py-2.5 text-sm font-semibold"
              >
                <option value="starter">Starters</option>
                <option value="silence_breaker">Break Silence</option>
                <option value="gentle_checkin">Check-In</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Context</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  placeholder="Optional topic"
                  className="flex-1 rounded-[12px] border border-[var(--fm-border)] bg-white px-3.5 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void generateStarters()}
                  disabled={loadingPrompts}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[var(--fm-coral)] text-white text-sm font-bold cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${
                      loadingPrompts ? "animate-spin motion-reduce:animate-none" : ""
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {starters.map((st, idx) => (
              <div
                key={st.id}
                className="rounded-[28px] border-2 p-6 flex flex-col justify-between space-y-4 shadow-[var(--shadow-card)] home-card-hover"
                style={{
                  backgroundColor:
                    idx % 3 === 0 ? "#FFE1D1" : idx % 3 === 1 ? "#FFEAAC" : "#DDD3F5",
                  borderColor:
                    idx % 3 === 0 ? "#F3BCA0" : idx % 3 === 1 ? "#E9C862" : "#C1B1E8",
                }}
              >
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)]">
                    <Sparkles className="w-3 h-3" />
                    {st.topic_tag}
                  </span>
                  <p className="font-semibold text-base">
                    {st.prompt_caller_language}
                  </p>
                  <div className="rounded-[14px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-3 text-sm">
                    <span className="text-[11px] font-bold text-[var(--fm-coral-ink)] block mb-0.5">
                      {memberLangMeta.name}
                    </span>
                    {st.prompt_member_language}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={playingId === st.id}
                    onClick={() =>
                      void handleListenText(
                        st.id,
                        st.prompt_member_language,
                        activeMember?.preferred_language || "hi-IN"
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[12px] border border-[var(--fm-border)] bg-white py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Volume2
                      className={`w-4 h-4 ${
                        playingId === st.id ? "animate-pulse motion-reduce:animate-none" : ""
                      }`}
                    />
                    {playingId === st.id ? "Playing..." : "Listen"}
                  </button>
                  {activeMember && (
                    <Link
                      href={`/call/${activeMember.id}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[var(--fm-forest)] text-white px-3.5 py-2 text-xs font-bold"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Call
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
