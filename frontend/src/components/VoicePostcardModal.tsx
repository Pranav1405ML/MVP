"use client";

import React, { useRef, useState } from "react";
import { Mic, Send, Sparkles, X } from "lucide-react";
import { api } from "@/lib/api";
import { LanguageCode } from "@/lib/types";
import { useApp } from "./AppContext";

const PRESETS = [
  "Stuck in work/class right now — thinking of you, calling tomorrow!",
  "Just wanted to say hello and hope you ate well today.",
  "Missing home today! Let's talk soon.",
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
      <div className="max-w-md w-full rounded-[16px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--cfm-coral)]" />
            <h2 className="font-display text-xl font-bold">
              Voice Postcard to {memberName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--cfm-sand)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--cfm-navy-muted)]">
          Translated &amp; spoken in {memberName}&apos;s language. Snoozes this reminder to tomorrow.
        </p>

        {error && (
          <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-3 py-2 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setText(p)}
              className="text-left text-xs px-3 py-1.5 rounded-[10px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)] cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>

        <form onSubmit={handleSend} className="space-y-3">
          <textarea
            rows={3}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Record a 10s note or type a warm quick hello..."
            className="w-full rounded-[12px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleRecord}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-bold cursor-pointer ${
                recording
                  ? "bg-[var(--cfm-coral-dark)] text-white animate-pulse"
                  : "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] border border-[var(--cfm-sage-border)]"
              }`}
            >
              <Mic className="w-4 h-4" />
              {recording ? "Stop Recording" : "Record 10s"}
            </button>

            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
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
