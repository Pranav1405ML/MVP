"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mic, MicOff, PhoneOff, Send, Volume2, Wifi } from "lucide-react";
import { api, getWsBase } from "@/lib/api";
import { LANGUAGES, getLanguageMeta } from "@/lib/languages";
import { playBase64AudioOrBrowser, speakWithBrowser } from "@/lib/speech";
import { LanguageCode } from "@/lib/types";
import { useApp } from "@/components/AppContext";

interface CaptionEntry {
  id: string;
  speakerName: string;
  originalText: string;
  translatedText: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
}

function JoinRoomInner() {
  const params = useParams<{ roomId: string }>();
  const searchParams = useSearchParams();
  const { user } = useApp();

  const roomId = params?.roomId || "room";
  const hostName = searchParams.get("host") || "Family";
  const hostLang = (searchParams.get("hostLang") as LanguageCode) || "en-IN";
  const initialMyLang =
    (searchParams.get("targetLang") as LanguageCode) ||
    user?.preferred_language ||
    "hi-IN";

  const [myLang, setMyLang] = useState<LanguageCode>(initialMyLang);
  const [peerCount, setPeerCount] = useState(1);
  const [muted, setMuted] = useState(false);
  const [recording, setRecording] = useState(false);
  const [draft, setDraft] = useState("");
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const nextIdRef = useRef(0);

  useEffect(() => {
    let closed = false;
    const ws = new WebSocket(`${getWsBase()}/ws/call/${encodeURIComponent(roomId)}`);
    wsRef.current = ws;

    const ensurePeer = async (initiator: boolean) => {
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
          stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        }
      } catch {
        // mic optional
      }

      if (initiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(JSON.stringify({ type: "offer", offer }));
      }
      return pc;
    };

    ws.onmessage = async (ev) => {
      if (closed) return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "room-ready" || msg.type === "peer-left") {
          setPeerCount(msg.peer_count || 1);
        } else if (msg.type === "peer-joined") {
          setPeerCount(msg.peer_count || 2);
          await ensurePeer(true);
        } else if (msg.type === "offer") {
          const pc = await ensurePeer(false);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(JSON.stringify({ type: "answer", answer }));
        } else if (msg.type === "answer" && pcRef.current) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.answer));
        } else if (msg.type === "ice-candidate" && pcRef.current) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } else if (msg.type === "caption" && msg.entry) {
          setCaptions((prev) => [...prev, msg.entry]);
          speakWithBrowser(msg.entry.translatedText, msg.entry.targetLanguage);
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
  }, [roomId]);

  const sendMessage = async (textInput: string) => {
    const text = textInput.trim();
    if (!text) return;
    setStatusError(null);
    try {
      const res = await api.voiceTurn({
        speaker_role: "callee",
        speaker_name: user?.name || "Guest",
        text,
        source_language: myLang,
        target_language: hostLang,
        include_tts: true,
      });
      nextIdRef.current += 1;
      const entry: CaptionEntry = {
        id: `cap-${nextIdRef.current}`,
        speakerName: res.speaker_name,
        originalText: res.original_text,
        translatedText: res.translated_text,
        sourceLanguage: res.source_language,
        targetLanguage: res.target_language,
      };
      setCaptions((prev) => [...prev, entry]);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "caption", entry }));
      }
      await playBase64AudioOrBrowser({
        audioBase64: res.audio_base64,
        mimeType: res.audio_mime_type,
        text: res.translated_text,
        language: res.target_language,
        useBrowserFallback: res.use_browser_speech_fallback,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Failed to translate.");
    }
  };

  const toggleMic = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const stt = await api.speechToText(blob, myLang);
        if (stt.transcript) await sendMessage(stt.transcript);
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setStatusError("Microphone access unavailable.");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--cfm-navy-muted)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-paper)] border border-[var(--cfm-border)]">
          <Wifi className="w-3.5 h-3.5 text-[var(--cfm-sage)]" />
          {peerCount} in call
        </span>
      </div>

      <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Call with {hostName}</h1>
            <p className="text-xs text-[var(--cfm-navy-muted)]">
              {hostName} speaks {getLanguageMeta(hostLang).name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
              }}
              className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {muted ? "Muted" : "Mic"}
            </button>
            <Link
              href="/"
              className="px-4 py-2 rounded-[10px] bg-[var(--cfm-coral-dark)] text-white text-sm font-bold inline-flex items-center gap-1.5"
            >
              <PhoneOff className="w-4 h-4" />
              Leave
            </Link>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Your Language</label>
          <select
            value={myLang}
            onChange={(e) => setMyLang(e.target.value as LanguageCode)}
            className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2 text-sm font-semibold"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.nativeName})
              </option>
            ))}
          </select>
        </div>

        {statusError && (
          <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
            {statusError}
          </div>
        )}

        <div className="space-y-2.5 max-h-72 overflow-y-auto">
          {captions.map((c) => (
            <div
              key={c.id}
              className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--cfm-navy-muted)]">
                <span>{c.speakerName}</span>
                <button
                  type="button"
                  onClick={() => speakWithBrowser(c.translatedText, c.targetLanguage)}
                  className="cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="font-semibold text-base mt-1">{c.translatedText}</p>
              <p className="text-xs text-[var(--cfm-navy-muted)] mt-0.5">{c.originalText}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = draft;
            setDraft("");
            sendMessage(text);
          }}
          className="flex gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            className={`px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer inline-flex items-center gap-1.5 ${
              recording
                ? "bg-[var(--cfm-coral-dark)] text-white"
                : "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)]"
            }`}
          >
            <Mic className="w-4 h-4" />
            {recording ? "Stop" : "Speak"}
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type message..."
            className="flex-1 rounded-[12px] border border-[var(--cfm-border)] bg-white px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="px-5 py-2.5 rounded-[12px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

export default function JoinCallPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      }
    >
      <JoinRoomInner />
    </Suspense>
  );
}
