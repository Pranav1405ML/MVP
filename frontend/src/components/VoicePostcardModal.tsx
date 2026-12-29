"use client";

import React, { useRef, useState } from "react";
import { Mail, Mic, Send, X } from "lucide-react";
import { api } from "@/lib/api";
import { LanguageCode } from "@/lib/types";
import { useApp } from "./AppContext";
import { AudioWaveform } from "./FamiliIllustrations";

const PRESETS = [
  "Busy right now — thinking of you, calling tomorrow!",
  "Just wanted to say hello and hope you ate well today.",
  "Missing home today! Let's catch up soon.",
];

export function VoicePostcardModal({
  memberId,
  memberName,
  reminderId,
  onClose,
  onSent,
}: {
  memberId: string;
  memberName: string;
  reminderId?: string | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const { user } = useApp();
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const myLang: LanguageCode = user?.preferred_language ?? "en-IN";

  const toggleRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        try {
          const stt = await api.speechToText(blob, myLang);
          if (stt.transcript) {
            setText(stt.transcript);
          } else {
            setError("No speech detected.");
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not transcribe.");
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone unavailable; pick a quick note or type below.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await api.sendPostcard({
        member_id: memberId,
        reminder_id: reminderId,
        text: text.trim(),
        source_language: myLang,
      });
      onSent();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send postcard.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--cfm-overlay-soft)] backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-md w-full rounded-[28px] bg-[var(--fm-paper)] border border-[var(--fm-border)] p-6 sm:p-7 shadow-[var(--shadow-lift)] space-y-5 animate-warm-fade-up">
        {/* Postcard stamp header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[16px] bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)] border border-[var(--fm-leaf-border)] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-[var(--fm-ink)] leading-tight">
                Voice Postcard
              </h2>
              <p className="text-xs font-medium text-[var(--fm-muted)]">
                For {memberName} • translated &amp; spoken warmly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-[var(--fm-ivory-warm)] hover:bg-[var(--fm-sand)] cursor-pointer text-[var(--fm-ink-2)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-[14px] bg-[var(--fm-coral-soft)] border border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] px-3.5 py-2.5 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--fm-muted)]">
            Quick warm notes
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setText(p)}
                className="text-left text-xs font-medium px-3.5 py-2 rounded-[14px] bg-[var(--fm-sun-soft)]/70 border border-[var(--fm-sun-border)] hover:bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSend} className="space-y-3.5">
          <textarea
            rows={3}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Record a 10-second hello or write a sweet note..."
            className="w-full rounded-[16px] border border-[var(--fm-border)] bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]"
          />

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={toggleRecord}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer ${
                recording
                  ? "bg-[var(--fm-coral-deep)] text-white"
                  : "bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)] border border-[var(--fm-leaf-border)] hover:bg-[#d2eee0]"
              }`}
            >
              {recording ? (
                <AudioWaveform active tone="sun" bars={4} height={14} />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              {recording ? "Stop Recording" : "Record 10s"}
            </button>

            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full home-btn-coral text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sending ? "Sending..." : "Send Postcard"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
