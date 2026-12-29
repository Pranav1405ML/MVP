"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Heart,
  MessageSquareHeart,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wifi,
} from "lucide-react";
import { api, getWsBase } from "@/lib/api";
import { LANGUAGES, getLanguageMeta } from "@/lib/languages";
import { playBase64AudioOrBrowser, speakWithBrowser } from "@/lib/speech";
import { ConversationStarter, FamilyMember, LanguageCode } from "@/lib/types";
import { useApp } from "./AppContext";
import { FamilyAvatar } from "./FamilyAvatar";
import { ModeBadge } from "./ModeBadge";
import { AudioWaveform } from "./FamiliIllustrations";

interface CaptionEntry {
  id: string;
  speakerRole: "caller" | "callee";
  speakerName: string;
  originalText: string;
  translatedText: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  mode: "live" | "demo";
  timestamp: string;
}

export function VoiceCallWorkspace({
  member,
  roomId,
}: {
  member: FamilyMember;
  roomId: string;
}) {
  const { user, systemStatus } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [callerLangOverride, setCallerLangOverride] = useState<LanguageCode | null>(null);
  const callerLang = callerLangOverride ?? user?.preferred_language ?? "en-IN";
  const [calleeLang, setCalleeLang] = useState<LanguageCode>(member.preferred_language);
  const [callState, setCallState] = useState<"connecting" | "connected" | "ended">("connecting");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [peerCount, setPeerCount] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [draftText, setDraftText] = useState("");
  const [sendingTurn, setSendingTurn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [assistantFocus, setAssistantFocus] = useState<
    "starter" | "silence_breaker" | "gentle_checkin"
  >("starter");
  const [starters, setStarters] = useState<ConversationStarter[]>([]);
  const [loadingStarters, setLoadingStarters] = useState(false);

  const [showConsentModal, setShowConsentModal] = useState(false);
  const [callerConsent, setCallerConsent] = useState(false);
  const [calleeConsent, setCalleeConsent] = useState(false);
  const [generateSummary, setGenerateSummary] = useState(true);
  const [memoryTitle, setMemoryTitle] = useState(`Call with ${member.name}`);
  const [memoryNotes, setMemoryNotes] = useState("");
  const [memoryMood, setMemoryMood] = useState("warm");
  const [savingMemory, setSavingMemory] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setCallState("connected"), 450);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (callState !== "connected") return;
    const interval = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [callState]);

  useEffect(() => {
    let cancelled = false;
    api
      .getConversationStarters({
        member_id: member.id,
        mode_focus: assistantFocus,
        caller_language: callerLang,
      })
      .then((res) => {
        if (!cancelled) setStarters(res.starters);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingStarters(false);
      });
    return () => {
      cancelled = true;
    };
  }, [assistantFocus, member.id, callerLang]);

  // WebRTC + Live Caption WebSocket Room
  useEffect(() => {
    let closed = false;
    const ws = new WebSocket(`${getWsBase()}/ws/call/${encodeURIComponent(roomId)}`);
    wsRef.current = ws;

    const ensurePeerConnection = async (initiator: boolean) => {
      if (pcRef.current) return pcRef.current;
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      pcRef.current = pc;

      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ice-candidate", candidate: ev.candidate }));
        }
      };

      pc.ontrack = (ev) => {
        if (remoteAudioRef.current && ev.streams[0]) {
          remoteAudioRef.current.srcObject = ev.streams[0];
        }
      };

      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          localStreamRef.current = stream;
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }
      } catch {
        // mic optional
      }

      if (initiator) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "offer", offer }));
          }
        } catch {
          // ignore
        }
      }
      return pc;
    };

    ws.onmessage = async (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "room-ready") {
          setPeerCount(msg.peer_count || 1);
        } else if (msg.type === "peer-joined") {
          setPeerCount(msg.peer_count || 2);
          await ensurePeerConnection(true);
        } else if (msg.type === "peer-left") {
          setPeerCount(msg.peer_count || 1);
        } else if (msg.type === "offer") {
          const pc = await ensurePeerConnection(false);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(JSON.stringify({ type: "answer", answer }));
        } else if (msg.type === "answer") {
          if (pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.answer));
          }
        } else if (msg.type === "ice-candidate" && pcRef.current) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } else if (msg.type === "caption" && msg.entry) {
          setCaptions((prev) => [...prev, msg.entry]);
          if (user?.auto_play_translated_tts !== false) {
            speakWithBrowser(msg.entry.translatedText, msg.entry.targetLanguage);
          }
        }
      } catch {
        // ignore
      }
    };

    return () => {
      closed = true;
      ws.close();
      pcRef.current?.close();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [roomId, user?.auto_play_translated_tts]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
  };

  const sendVoiceTurn = async (textInput: string) => {
    const text = textInput.trim();
    if (!text) return;
    setSendingTurn(true);
    setStatusError(null);
    try {
      const res = await api.voiceTurn({
        speaker_role: "caller",
        speaker_name: user?.name || "You",
        text,
        source_language: callerLang,
        target_language: calleeLang,
        include_tts: user?.auto_play_translated_tts ?? true,
      });

      const entry: CaptionEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speakerRole: "caller",
        speakerName: res.speaker_name,
        originalText: res.original_text,
        translatedText: res.translated_text,
        sourceLanguage: res.source_language,
        targetLanguage: res.target_language,
        mode: res.mode,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setCaptions((prev) => [...prev, entry]);

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "caption", entry }));
      }

      if (user?.auto_play_translated_tts !== false) {
        await playBase64AudioOrBrowser({
          audioBase64: res.audio_base64,
          mimeType: res.audio_mime_type,
          text: res.translated_text,
          language: res.target_language,
          useBrowserFallback: res.use_browser_speech_fallback,
        });
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Translation failed.");
    } finally {
      setSendingTurn(false);
    }
  };

  const handleSendDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftText.trim()) return;
    const text = draftText;
    setDraftText("");
    await sendVoiceTurn(text);
  };

  const toggleMicRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setStatusError(null);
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
          const stt = await api.speechToText(blob, callerLang);
          if (!stt.transcript) {
            setStatusError("No speech detected.");
            return;
          }
          await sendVoiceTurn(stt.transcript);
        } catch (err) {
          setStatusError(err instanceof Error ? err.message : "Speech recognition failed.");
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setStatusError("Microphone access unavailable.");
    }
  };

  const handleEndCall = async () => {
    setCallState("ended");
    const lastLine =
      captions.length > 0 ? captions[captions.length - 1].translatedText : "";
    setMemoryNotes(
      captions.map((c) => `${c.speakerName}: ${c.originalText}`).join("\n")
    );
    try {
      if (lastLine) {
        await api.touchFamilyContact(member.id, lastLine.slice(0, 180));
      } else {
        await api.touchFamilyContact(member.id, "");
      }
    } catch {
      // non-blocking
    }
    setShowConsentModal(true);
  };

  const handleSaveConsentedMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callerConsent || !calleeConsent) {
      setConsentError("Both participants must consent.");
      return;
    }
    setSavingMemory(true);
    setConsentError(null);
    try {
      await api.createMemory({
        member_id: member.id,
        title: memoryTitle.trim() || `Call with ${member.name}`,
        notes: memoryNotes.trim() || `Call with ${member.name}`,
        mood: memoryMood,
        tags: member.interests.slice(0, 2),
        caller_consent: callerConsent,
        callee_consent: calleeConsent,
        generate_ai_summary: generateSummary,
        call_transcript: captions.map((c) => ({
          speaker: c.speakerName,
          original_text: c.originalText,
          translated_text: c.translatedText,
        })),
      });
      setMemorySaved(true);
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : "Could not save memory.");
    } finally {
      setSavingMemory(false);
    }
  };

  const copyJoinLink = () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/join/${encodeURIComponent(
      roomId
    )}?host=${encodeURIComponent(user?.name || "Caller")}&hostLang=${encodeURIComponent(
      callerLang
    )}&targetLang=${encodeURIComponent(calleeLang)}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const formattedTimer = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60
  ).padStart(2, "0")}`;

  const callerMeta = getLanguageMeta(callerLang);
  const calleeMeta = getLanguageMeta(calleeLang);

  return (
    <div className="space-y-5">
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--cfm-navy-muted)] hover:text-[var(--cfm-navy)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge mode={systemStatus?.mode ?? "demo"} />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-paper)] border border-[var(--cfm-border)]">
            <Wifi className="w-3.5 h-3.5 text-[var(--cfm-sage)]" />
            {peerCount} in room
          </span>
          <button
            type="button"
            onClick={copyJoinLink}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedLink ? "Copied Invite Link" : "Invite Family Member"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Call + Live Captions */}
        <section className="lg:col-span-7 space-y-4">
          <div
            className="rounded-[28px] border border-[var(--fm-border)] p-5 sm:p-6 shadow-[var(--shadow-card)]"
            style={{
              background:
                "linear-gradient(155deg, #FFFBF6 0%, #FFF2EA 58%, #FFF7E0 100%)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className={callState === "connected" ? "animate-gentle-pulse" : ""}>
                  <FamilyAvatar style={member.avatar_style} size={senior ? 78 : 66} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                        callState === "connected"
                          ? "bg-[var(--fm-leaf)]"
                          : callState === "connecting"
                          ? "bg-[var(--fm-sun)]"
                          : "bg-stone-400"
                      }`}
                    />
                    <span className="font-mono-label text-xs font-bold text-[var(--fm-ink-2)]">
                      {callState === "connected" ? formattedTimer : callState}
                    </span>
                    <AudioWaveform
                      active={callState === "connected" && !muted}
                      tone="coral"
                      bars={5}
                      height={14}
                    />
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fm-ink)]">
                    {member.name}
                  </h1>
                  <p className="text-xs font-semibold text-[var(--fm-muted)]">
                    {member.relationship}
                    {member.location ? ` • ${member.location}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`inline-flex items-center gap-1.5 rounded-full font-bold border px-4 py-2.5 text-sm cursor-pointer ${
                    muted
                      ? "bg-[var(--fm-coral-soft)] text-[var(--fm-coral-ink)] border-[var(--fm-coral-border)]"
                      : "bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)] border-[var(--fm-leaf-border)]"
                  }`}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {muted ? "Muted" : "Mic"}
                </button>

                <button
                  type="button"
                  onClick={handleEndCall}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fm-coral-deep)] hover:bg-[var(--cfm-coral-danger-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer shadow-[var(--shadow-coral)]"
                >
                  <PhoneOff className="w-4 h-4" />
                  End
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--cfm-border)]">
              <div>
                <label className="block text-[11px] font-bold text-[var(--cfm-navy-muted)] mb-1">
                  Your Language ({user?.name || "You"})
                </label>
                <select
                  value={callerLang}
                  onChange={(e) => setCallerLangOverride(e.target.value as LanguageCode)}
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--cfm-coral-ink)] mb-1">
                  {member.name}&apos;s Language
                </label>
                <select
                  value={calleeLang}
                  onChange={(e) => setCalleeLang(e.target.value as LanguageCode)}
                  className="w-full rounded-[10px] border border-[var(--cfm-coral-border-soft)] bg-white px-3 py-2 text-sm font-semibold"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Captions Box */}
          <div className="home-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Live Captions</h2>
              <span className="text-xs font-semibold text-[var(--cfm-navy-muted)]">
                {callerMeta.shortTag} → {calleeMeta.shortTag}
              </span>
            </div>

            {statusError && (
              <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] border border-[var(--cfm-coral-border)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
                {statusError}
              </div>
            )}

            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
              {captions.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-[var(--cfm-border)] bg-[var(--cfm-cream)] p-6 text-center text-sm text-[var(--cfm-navy-muted)]">
                  Hold or click <strong>Speak</strong> or type below to translate live.
                </div>
              ) : (
                captions.map((cap) => (
                  <div
                    key={cap.id}
                    className="rounded-[12px] p-4 border bg-[var(--cfm-cream)] border-[var(--cfm-border)]"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-[var(--cfm-navy-muted)]">
                        {cap.speakerName} • {getLanguageMeta(cap.sourceLanguage).shortTag} →{" "}
                        {getLanguageMeta(cap.targetLanguage).shortTag}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakWithBrowser(cap.translatedText, cap.targetLanguage)
                        }
                        className="p-1 rounded-lg hover:bg-white cursor-pointer"
                        title="Play audio"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className={`font-semibold text-[var(--cfm-navy)] ${senior ? "text-xl" : "text-base"}`}>
                      {cap.translatedText}
                    </p>
                    <p className="mt-1 text-xs text-[var(--cfm-navy-muted)]">
                      {cap.originalText}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendDraft} className="flex flex-wrap gap-2 pt-2 border-t border-[var(--cfm-border)]">
              <button
                type="button"
                onClick={toggleMicRecording}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
                  recording
                    ? "bg-[var(--cfm-coral-dark)] text-white animate-pulse"
                    : "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] border border-[var(--cfm-sage-border)]"
                }`}
              >
                <Mic className="w-4 h-4" />
                {recording ? "Stop" : "Speak"}
              </button>

              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={`Message in ${callerMeta.name}...`}
                className="flex-1 min-w-[160px] rounded-[12px] border border-[var(--cfm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
              />

              <button
                type="submit"
                disabled={sendingTurn || !draftText.trim()}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </div>
        </section>

        {/* Right: AI Starters */}
        <aside className="lg:col-span-5">
          <div className="home-card p-5 sm:p-6 space-y-4">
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
              {loadingStarters ? (
                <div className="p-4 text-center text-xs text-[var(--cfm-navy-muted)]">
                  Loading...
                </div>
              ) : (
                starters.map((st) => (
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
                          speakWithBrowser(st.prompt_member_language, calleeLang)
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cfm-navy-muted)] cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Listen
                      </button>
                      <button
                        type="button"
                        onClick={() => sendVoiceTurn(st.prompt_caller_language)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-[10px] bg-[var(--cfm-navy)] text-white text-xs font-bold cursor-pointer"
                      >
                        <MessageSquareHeart className="w-3.5 h-3.5" />
                        Send
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Consent Memory Modal */}
      {showConsentModal && (
        <div
          className="fixed inset-0 z-50 bg-[var(--cfm-overlay-soft)] backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-xl">
            {memorySaved ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[var(--cfm-sage)]" />
                <h2 className="font-display text-2xl font-bold">Memory Saved</h2>
                <div className="flex justify-center gap-3">
                  <Link
                    href="/memories"
                    className="px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
                  >
                    Memories
                  </Link>
                  <Link
                    href="/"
                    className="px-5 py-2.5 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                  >
                    Dashboard
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveConsentedMemory} className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-6 h-6 text-[var(--cfm-coral)]" />
                  <h2 className="font-display text-xl font-bold">Save Call Memory?</h2>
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
                    {member.name} consents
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

                <select
                  value={memoryMood}
                  onChange={(e) => setMemoryMood(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
                >
                  <option value="warm">Warm</option>
                  <option value="joyful">Joyful</option>
                  <option value="grateful">Grateful</option>
                  <option value="nostalgic">Nostalgic</option>
                </select>

                <div className="flex items-center justify-between pt-2">
                  <Link
                    href="/"
                    className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
                  >
                    Skip
                  </Link>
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
