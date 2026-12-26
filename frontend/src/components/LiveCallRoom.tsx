"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  FileText,
  Heart,
  MessageSquareHeart,
  Mic,
  Paperclip,
  PhoneOff,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { api, resolveMediaUrl } from "@/lib/api";
import { LANGUAGES, getLanguageMeta } from "@/lib/languages";
import { playBase64AudioOrBrowser, speakWithBrowser } from "@/lib/speech";
import {
  CallSession,
  CallTurnEvent,
  ConversationStarter,
  FamilyMember,
  LanguageCode,
  MemoryEntry,
  MemoryMediaItem,
  MemoryType,
} from "@/lib/types";
import { useApp } from "./AppContext";
import { ModeBadge } from "./ModeBadge";

export function LiveCallRoom({ callId }: { callId: string }) {
  const { user, systemStatus } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [session, setSession] = useState<CallSession | null>(null);
  const [turns, setTurns] = useState<CallTurnEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [seconds, setSeconds] = useState(0);
  const [draftText, setDraftText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<MemoryMediaItem[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [starters, setStarters] = useState<ConversationStarter[]>([]);
  const [lastMemory, setLastMemory] = useState<MemoryEntry | null>(null);
  const [calleeMatchedMemberId, setCalleeMatchedMemberId] = useState<string | null>(null);
  const [assistantFocus, setAssistantFocus] = useState<
    "starter" | "silence_breaker" | "gentle_checkin"
  >("starter");

  const [showConsentModal, setShowConsentModal] = useState(false);
  const [memoryType, setMemoryType] = useState<MemoryType>("story");
  const [selectedMemoryMedia, setSelectedMemoryMedia] = useState<MemoryMediaItem[]>([]);
  const [callerConsent, setCallerConsent] = useState(false);
  const [calleeConsent, setCalleeConsent] = useState(false);
  const [generateSummary, setGenerateSummary] = useState(true);
  const [memoryTitle, setMemoryTitle] = useState("");
  const [memoryNotes, setMemoryNotes] = useState("");
  const [memoryMood, setMemoryMood] = useState("warm");
  const [savingMemory, setSavingMemory] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const lastSeqRef = useRef(0);
  const allTurnsRef = useRef<CallTurnEvent[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const shownConsentRef = useRef(false);

  const isCaller = Boolean(user && session && session.caller_user_id === user.id);
  const partnerName = session
    ? isCaller
      ? session.callee_name
      : session.caller_name
    : "";
  const myLang: LanguageCode = session
    ? isCaller
      ? session.caller_language
      : session.callee_language
    : user?.preferred_language ?? "en-IN";
  const partnerLang: LanguageCode = session
    ? isCaller
      ? session.callee_language
      : session.caller_language
    : "hi-IN";

  const memoryTargetMemberId = isCaller
    ? session?.member_id || null
    : calleeMatchedMemberId;

  const allCallAttachments = useMemo(() => {
    const seen = new Set<string>();
    const list: MemoryMediaItem[] = [];
    for (const t of turns) {
      for (const att of t.attachments || []) {
        if (!seen.has(att.id)) {
          seen.add(att.id);
          list.push(att);
        }
      }
    }
    return list;
  }, [turns]);

  // Poll call state + incoming translated turns & attachments every 700ms
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const sync = async () => {
      try {
        const res = await api.syncCall(callId, lastSeqRef.current);
        if (cancelled) return;
        setSession(res.session);
        setLoadError(null);

        if (res.turns.length > 0) {
          lastSeqRef.current = res.turns[res.turns.length - 1].seq;
          allTurnsRef.current = [...allTurnsRef.current, ...res.turns];
          setTurns(allTurnsRef.current);

          const incomingSpoken = res.turns.filter(
            (t) => t.sender_user_id !== user.id && Boolean(t.translated_text.trim())
          );
          const latestIncoming = incomingSpoken[incomingSpoken.length - 1];
          if (latestIncoming && user.auto_play_translated_tts !== false) {
            await playBase64AudioOrBrowser({
              audioBase64: latestIncoming.audio_base64,
              mimeType: latestIncoming.audio_mime_type,
              text: latestIncoming.translated_text,
              language: latestIncoming.target_language,
              useBrowserFallback: latestIncoming.use_browser_speech_fallback,
            });
          }
        }

        if (
          res.session.status === "ended" &&
          res.session.caller_user_id === user.id &&
          !shownConsentRef.current
        ) {
          shownConsentRef.current = true;
          const seenIds = new Set<string>();
          const sharedMedia: MemoryMediaItem[] = [];
          for (const t of allTurnsRef.current) {
            for (const att of t.attachments || []) {
              if (!seenIds.has(att.id)) {
                seenIds.add(att.id);
                sharedMedia.push(att);
              }
            }
          }
          if (sharedMedia.length > 0) {
            setSelectedMemoryMedia((prev) =>
              prev.length > 0 ? prev : sharedMedia
            );
          }
          setMemoryTitle(`Call with ${res.session.callee_name}`);
          setShowConsentModal(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load call.");
        }
      }
    };

    sync();
    const interval = setInterval(sync, 700);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [callId, user]);

  // Call duration timer once accepted
  useEffect(() => {
    if (session?.status !== "accepted") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [session?.status]);

  // Load AI starters + latest memory for caller, or match caller's card for callee
  useEffect(() => {
    if (!user || !session) return;
    let cancelled = false;
    if (session.caller_user_id === user.id) {
      api
        .getConversationStarters({
          member_id: session.member_id,
          mode_focus: assistantFocus,
          caller_language: session.caller_language,
        })
        .then((res) => {
          if (!cancelled) setStarters(res.starters);
        })
        .catch(() => {});

      api
        .getLatestMemory(session.member_id)
        .then((res) => {
          if (!cancelled) setLastMemory(res.latest);
        })
        .catch(() => {});
    } else {
      api
        .listFamily()
        .then((list: FamilyMember[]) => {
          if (cancelled) return;
          const callerName = session.caller_name.trim().toLowerCase();
          const match = list.find(
            (m) => m.name.trim().toLowerCase() === callerName
          );
          if (match) setCalleeMatchedMemberId(match.id);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [user, session, assistantFocus]);

  const sendMessage = async (
    textInput: string,
    attachmentsToSend: MemoryMediaItem[] = []
  ) => {
    const text = textInput.trim();
    if ((!text && attachmentsToSend.length === 0) || !session) return;
    setSending(true);
    setActionError(null);
    try {
      await api.sendCallTurn(session.id, {
        text,
        attachments: attachmentsToSend,
        source_language: myLang,
        target_language: partnerLang,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !session) return;
    const files = Array.from(fileList);
    e.target.value = "";

    setUploadingFiles(true);
    setActionError(null);
    try {
      const uploaded = await api.uploadCallAttachments(session.id, files);
      setPendingAttachments((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not upload file.");
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleAddAttachmentToMemory = (item: MemoryMediaItem) => {
    setSelectedMemoryMedia((prev) =>
      prev.some((m) => m.id === item.id) ? prev : [...prev, item]
    );
    if (!memoryTitle) {
      setMemoryTitle(item.filename || `Shared with ${partnerName}`);
    }
    if (!memoryNotes) {
      setMemoryNotes(
        turns
          .filter((t) => t.original_text)
          .map((t) => `${t.sender_name}: ${t.original_text}`)
          .join("\n") || `Shared ${item.filename} during call with ${partnerName}.`
      );
    }
    setMemorySaved(false);
    setShowConsentModal(true);
  };

  const toggleMic = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setActionError(null);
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
          const stt = await api.speechToText(blob, myLang);
          if (!stt.transcript) {
            setActionError("No speech detected.");
            return;
          }
          await sendMessage(stt.transcript);
        } catch (err) {
          setActionError(err instanceof Error ? err.message : "Speech recognition failed.");
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setActionError("Microphone unavailable on this browser.");
    }
  };

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    if (!session) return;
    try {
      const updated = await api.updateCallLanguage(session.id, nextLang);
      setSession(updated);
    } catch {
      // ignore
    }
  };

  const handleEndCall = async () => {
    if (!session) return;
    try {
      const ended = await api.endCall(session.id);
      setSession(ended);
      if (isCaller) {
        const lastTurn = turns[turns.length - 1];
        await api
          .touchFamilyContact(
            session.member_id,
            lastTurn && lastTurn.translated_text
              ? lastTurn.translated_text.slice(0, 180)
              : ""
          )
          .catch(() => {});
        setMemoryNotes(
          turns
            .filter((t) => t.original_text)
            .map((t) => `${t.sender_name}: ${t.original_text}`)
            .join("\n")
        );
        setMemoryTitle(`Call with ${session.callee_name}`);
        setSelectedMemoryMedia(allCallAttachments);
        shownConsentRef.current = true;
        setShowConsentModal(true);
      }
    } catch {
      // ignore
    }
  };

  const handleSaveConsentedMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !memoryTargetMemberId || !callerConsent || !calleeConsent) {
      setConsentError("Both participants must consent.");
      return;
    }
    setSavingMemory(true);
    setConsentError(null);
    try {
      await api.createMemory({
        member_id: memoryTargetMemberId,
        title: memoryTitle.trim() || `Call with ${partnerName}`,
        notes:
          memoryNotes.trim() ||
          `Shared moment during call with ${partnerName}.`,
        memory_type: memoryType,
        mood: memoryMood,
        tags: [],
        media: selectedMemoryMedia,
        caller_consent: callerConsent,
        callee_consent: calleeConsent,
        generate_ai_summary: generateSummary,
        call_transcript: turns
          .filter((t) => t.original_text)
          .map((t) => ({
            speaker: t.sender_name,
            original_text: t.original_text,
            translated_text: t.translated_text,
          })),
      });
      setMemorySaved(true);
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : "Could not save memory.");
    } finally {
      setSavingMemory(false);
    }
  };

  if (loadError) {
    return (
      <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4">
        <p className="font-bold">{loadError}</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
        >
          Back
        </Link>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="h-80 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
    );
  }

  const formattedTimer = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60
  ).padStart(2, "0")}`;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--cfm-navy-muted)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>
        <ModeBadge mode={systemStatus?.mode ?? "demo"} />
      </div>

      {/* Ringing / Declined / Ended States */}
      {session.status === "ringing" && (
        <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-5 shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral)] flex items-center justify-center animate-gentle-pulse">
            <Mic className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold">
              {session.callee_registered
                ? `Ringing ${partnerName}...`
                : `${partnerName} hasn't joined Famili`}
            </h1>
            <p className="text-sm text-[var(--cfm-navy-muted)] mt-1">
              {session.callee_registered
                ? `Waiting for ${partnerName} to accept on their device.`
                : "Add their registered email or phone number on their profile card so you can ring them directly."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-[12px] bg-[var(--cfm-coral-dark)] text-white text-sm font-bold cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            Cancel Call
          </button>
        </div>
      )}

      {session.status === "declined" && (
        <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4 shadow-sm">
          <h1 className="font-display text-2xl font-bold">{partnerName} declined</h1>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Back to Dashboard
          </Link>
        </div>
      )}

      {session.status === "ended" && !showConsentModal && (
        <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4 shadow-sm">
          <h1 className="font-display text-2xl font-bold">Call Ended</h1>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Back to Dashboard
          </Link>
        </div>
      )}

      {/* Active Connected 2-Person Call */}
      {session.status === "accepted" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 space-y-4">
            <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--cfm-sage)]" />
                    <span className="text-xs font-bold text-[var(--cfm-sage)]">
                      Connected • {formattedTimer}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl font-bold mt-0.5">{partnerName}</h1>
                  <p className="text-xs text-[var(--cfm-navy-muted)]">
                    Speaking {getLanguageMeta(partnerLang).name}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleEndCall}
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-[var(--cfm-coral-dark)] hover:bg-[var(--cfm-coral-danger-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  End Call
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--cfm-navy-muted)] mb-1">
                  Your Language ({user?.name})
                </label>
                <select
                  value={myLang}
                  onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Directional Captions & Shared Media */}
            <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Live Captions &amp; Sharing</h2>
                <span className="text-xs font-semibold text-[var(--cfm-navy-muted)]">
                  {getLanguageMeta(myLang).shortTag} ↔ {getLanguageMeta(partnerLang).shortTag}
                </span>
              </div>

              {actionError && (
                <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
                  {actionError}
                </div>
              )}

              {/* Memory-to-Call Loop */}
              {isCaller && lastMemory && (
                <div className="rounded-[12px] bg-[var(--cfm-marigold-soft)] border border-[var(--cfm-marigold-border-soft)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-bold text-[var(--cfm-marigold-ink)]">
                      Last memory:
                    </span>{" "}
                    <span>{lastMemory.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      sendMessage(
                        `Last time we talked about ${lastMemory.title} — how has that been going?`
                      )
                    }
                    className="px-2.5 py-1 rounded-[8px] bg-[var(--cfm-navy)] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Ask About This
                  </button>
                </div>
              )}

              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {turns.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[var(--cfm-border)] bg-[var(--cfm-cream)] p-6 text-center text-sm text-[var(--cfm-navy-muted)]">
                    Tap <strong>Speak</strong>, type, or <strong>Attach</strong> a photo, video, or document.
                  </div>
                ) : (
                  turns.map((t) => {
                    const isMine = t.sender_user_id === user?.id;
                    return (
                      <div
                        key={t.seq}
                        className={`rounded-[12px] p-4 border space-y-2 ${
                          isMine
                            ? "bg-[var(--cfm-navy-wash)] border-[var(--cfm-navy-border)]"
                            : "bg-[var(--cfm-coral-wash)] border-[var(--cfm-coral-tint)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--cfm-navy-muted)]">
                            {isMine ? "You" : t.sender_name}
                          </span>
                          {!isMine && t.translated_text && (
                            <button
                              type="button"
                              onClick={() =>
                                playBase64AudioOrBrowser({
                                  audioBase64: t.audio_base64,
                                  mimeType: t.audio_mime_type,
                                  text: t.translated_text,
                                  language: t.target_language,
                                  useBrowserFallback: t.use_browser_speech_fallback,
                                })
                              }
                              className="p-1 rounded-lg hover:bg-white cursor-pointer"
                              title="Replay audio"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {t.original_text && (
                          <>
                            <p className={`font-semibold text-[var(--cfm-navy)] ${senior ? "text-xl" : "text-base"}`}>
                              {isMine ? t.original_text : t.translated_text}
                            </p>
                            <p className="text-xs text-[var(--cfm-navy-muted)]">
                              {isMine
                                ? `${getLanguageMeta(t.target_language).name}: ${t.translated_text}`
                                : `${getLanguageMeta(t.source_language).name}: ${t.original_text}`}
                            </p>
                          </>
                        )}

                        {/* Shared Images / Videos / Audio / Documents */}
                        {t.attachments && t.attachments.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {t.attachments.map((att) => {
                              const src = resolveMediaUrl(att.url);
                              const alreadyAdded = selectedMemoryMedia.some(
                                (m) => m.id === att.id
                              );
                              return (
                                <div
                                  key={att.id}
                                  className="rounded-[10px] border border-[var(--cfm-border)] bg-white overflow-hidden"
                                >
                                  {att.media_type === "image" ? (
                                    <a href={src} target="_blank" rel="noopener noreferrer">
                                      <img
                                        src={src}
                                        alt={att.filename}
                                        className="w-full h-36 object-cover"
                                      />
                                    </a>
                                  ) : att.media_type === "video" ? (
                                    <video
                                      src={src}
                                      controls
                                      className="w-full h-36 object-cover bg-black"
                                    />
                                  ) : att.media_type === "audio" ? (
                                    <div className="p-2.5 space-y-1">
                                      <p className="text-xs font-semibold truncate">{att.filename}</p>
                                      <audio src={src} controls className="w-full h-8" />
                                    </div>
                                  ) : (
                                    <a
                                      href={src}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-3 flex items-center gap-2 hover:bg-[var(--cfm-cream)]"
                                    >
                                      <FileText className="w-5 h-5 text-[var(--cfm-coral)] shrink-0" />
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold truncate">{att.filename}</p>
                                        <p className="text-[11px] text-[var(--cfm-navy-muted)]">
                                          {(att.size_bytes / 1024).toFixed(0)} KB • Open
                                        </p>
                                      </div>
                                    </a>
                                  )}

                                  {memoryTargetMemberId && (
                                    <div className="px-2.5 py-1.5 border-t border-[var(--cfm-border)] bg-[var(--cfm-cream)] flex items-center justify-between">
                                      <span className="text-[11px] text-[var(--cfm-navy-muted)] truncate max-w-[110px]">
                                        {att.filename}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleAddAttachmentToMemory(att)}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--cfm-coral)] hover:underline cursor-pointer"
                                      >
                                        {alreadyAdded ? (
                                          <>
                                            <Check className="w-3 h-3" /> In Memory
                                          </>
                                        ) : (
                                          <>
                                            <BookmarkPlus className="w-3 h-3" /> Add to Memories
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pending File Chips */}
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--cfm-border)]">
                  {pendingAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-cream)] border border-[var(--cfm-border)]"
                    >
                      <span className="truncate max-w-[140px]">{att.filename}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) =>
                            prev.filter((m) => m.id !== att.id)
                          )
                        }
                        className="cursor-pointer hover:text-[var(--cfm-coral-danger)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = draftText;
                  const files = pendingAttachments;
                  setDraftText("");
                  setPendingAttachments([]);
                  sendMessage(text, files);
                }}
                className="flex flex-wrap gap-2 pt-2 border-t border-[var(--cfm-border)]"
              >
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
                    recording
                      ? "bg-[var(--cfm-coral-dark)] text-white animate-pulse"
                      : "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] border border-[var(--cfm-sage-border)]"
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  {recording ? "Stop" : "Speak"}
                </button>

                <label
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[12px] border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] text-sm font-bold cursor-pointer"
                  title="Share image, video, audio, or document"
                >
                  <Paperclip className="w-4 h-4 text-[var(--cfm-coral)]" />
                  <span className="hidden sm:inline">
                    {uploadingFiles ? "Uploading..." : "Attach"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                    multiple
                    disabled={uploadingFiles}
                    onChange={handleFileAttach}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`Message in ${getLanguageMeta(myLang).name}...`}
                  className="flex-1 min-w-[140px] rounded-[12px] border border-[var(--cfm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
                />

                <button
                  type="submit"
                  disabled={
                    sending || (!draftText.trim() && pendingAttachments.length === 0)
                  }
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          </section>

          {/* AI Prompts for Caller */}
          {isCaller && (
            <aside className="lg:col-span-5">
              <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Sparkles className="w-4 h-4 text-[var(--cfm-coral)]" />
                  Conversation Prompts
                </div>

                <div className="grid grid-cols-3 gap-1 bg-[var(--cfm-cream)] p-1 rounded-[12px] border border-[var(--cfm-border)]">
                  {[
                    { id: "starter", label: "Starters" },
                    { id: "silence_breaker", label: "Silence" },
                    { id: "gentle_checkin", label: "Check-In" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setAssistantFocus(
                          tab.id as "starter" | "silence_breaker" | "gentle_checkin"
                        )
                      }
                      className={`py-1.5 rounded-[10px] text-xs font-bold cursor-pointer ${
                        assistantFocus === tab.id
                          ? "bg-white text-[var(--cfm-navy)] shadow-xs"
                          : "text-[var(--cfm-navy-muted)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {starters.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2"
                    >
                      <p className="font-semibold text-sm">{st.prompt_caller_language}</p>
                      <p className="text-xs text-[var(--cfm-coral-ink)]">{st.prompt_member_language}</p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            speakWithBrowser(st.prompt_member_language, partnerLang)
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cfm-navy-muted)] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(st.prompt_caller_language)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-[10px] bg-[var(--cfm-navy)] text-white text-xs font-bold cursor-pointer"
                        >
                          <MessageSquareHeart className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Consent Memory Modal (Mid-Call Attachment Save OR Post-Call Save) */}
      {showConsentModal && (
        <div
          className="fixed inset-0 z-50 bg-[var(--cfm-overlay-soft)] backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            {memorySaved ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[var(--cfm-sage)]" />
                <h2 className="font-display text-2xl font-bold">Memory Saved</h2>
                <p className="text-xs text-[var(--cfm-navy-muted)]">
                  Synced to both your and {partnerName}&apos;s Memory Journals.
                </p>
                <div className="flex justify-center gap-3">
                  <Link
                    href="/memories"
                    className="px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
                  >
                    Memories
                  </Link>
                  {session.status === "accepted" ? (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="px-5 py-2.5 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
                    >
                      Back to Call
                    </button>
                  ) : (
                    <Link
                      href="/"
                      className="px-5 py-2.5 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                    >
                      Dashboard
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveConsentedMemory} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-6 h-6 text-[var(--cfm-coral)]" />
                    <h2 className="font-display text-xl font-bold">Save Call Memory?</h2>
                  </div>
                  {session.status === "accepted" && (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="p-1 rounded-full hover:bg-[var(--cfm-sand)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {consentError && (
                  <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
                    {consentError}
                  </div>
                )}

                <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2">
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={callerConsent}
                      onChange={(e) => setCallerConsent(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-coral)]"
                    />
                    {user?.name || "You"} consent
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calleeConsent}
                      onChange={(e) => setCalleeConsent(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-coral)]"
                    />
                    {partnerName} consents
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--cfm-navy-muted)] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={generateSummary}
                      onChange={(e) => setGenerateSummary(e.target.checked)}
                      className="w-4 h-4 accent-[var(--cfm-sage)]"
                    />
                    Generate short summary
                  </label>
                </div>

                {selectedMemoryMedia.length > 0 && (
                  <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3 space-y-2">
                    <div className="text-xs font-bold uppercase text-[var(--cfm-navy-muted)]">
                      Shared Files to Include ({selectedMemoryMedia.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedMemoryMedia.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-white border border-[var(--cfm-border)]"
                        >
                          <span className="truncate max-w-[140px]">{att.filename}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedMemoryMedia((prev) =>
                                prev.filter((m) => m.id !== att.id)
                              )
                            }
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={memoryTitle}
                  onChange={(e) => setMemoryTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
                />

                <textarea
                  rows={2}
                  value={memoryNotes}
                  onChange={(e) => setMemoryNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={memoryType}
                    onChange={(e) => setMemoryType(e.target.value as MemoryType)}
                    className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
                  >
                    <option value="story">Story / Blessing</option>
                    <option value="recipe">Family Recipe</option>
                    <option value="care_note">Care &amp; Health</option>
                    <option value="general">Moment</option>
                  </select>

                  <select
                    value={memoryMood}
                    onChange={(e) => setMemoryMood(e.target.value)}
                    className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="warm">Warm</option>
                    <option value="joyful">Joyful</option>
                    <option value="grateful">Grateful</option>
                    <option value="nostalgic">Nostalgic</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-2">
                  {session.status === "accepted" ? (
                    <button
                      type="button"
                      onClick={() => setShowConsentModal(false)}
                      className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : (
                    <Link
                      href="/"
                      className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                    >
                      Skip
                    </Link>
                  )}
                  <button
                    type="submit"
                    disabled={savingMemory || !callerConsent || !calleeConsent}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Heart className="w-4 h-4" />
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
