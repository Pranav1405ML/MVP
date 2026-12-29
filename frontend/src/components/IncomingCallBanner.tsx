"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PhoneIncoming, PhoneOff } from "lucide-react";
import { api } from "@/lib/api";
import { getLanguageMeta } from "@/lib/languages";
import { CallSession } from "@/lib/types";
import { useApp } from "./AppContext";
import { AudioWaveform } from "./FamiliIllustrations";

export function IncomingCallBanner() {
  const { user } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [incoming, setIncoming] = useState<CallSession | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const call = await api.getIncomingCall();
        if (cancelled) return;
        if (call && pathname === `/call/live/${call.id}`) {
          setIncoming(null);
        } else {
          setIncoming(call);
        }
      } catch {
        // ignore transient network errors
      }
    };

    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, pathname]);

  if (!user || !incoming) return null;

  const handleAccept = async () => {
    setBusy(true);
    try {
      const accepted = await api.acceptCall(incoming.id);
      setIncoming(null);
      router.push(`/call/live/${accepted.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    setBusy(true);
    try {
      await api.declineCall(incoming.id);
      setIncoming(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--cfm-overlay)] backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-sm w-full rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-coral-border)] p-8 shadow-[var(--shadow-lift)] text-center space-y-6 animate-warm-fade-up relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{
            background:
              "radial-gradient(circle at 50% 24%, var(--fm-coral-soft), transparent 62%)",
          }}
        />

        <div className="relative flex flex-col items-center">
          <div className="relative w-24 h-24 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-[var(--fm-coral)]/20 animate-ring-ripple" />
            <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-[var(--fm-coral)] to-[var(--fm-orange)] text-white flex items-center justify-center shadow-[var(--shadow-coral)]">
              <PhoneIncoming className="w-9 h-9" />
            </div>
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] border border-[var(--fm-sun-border)] text-xs font-bold">
            Incoming Family Call
          </span>

          <h2 className="font-display text-3xl font-extrabold mt-2 text-[var(--fm-ink)]">
            {incoming.caller_name}
          </h2>
          <p className="text-sm text-[var(--fm-muted)] mt-1">
            Speaks {getLanguageMeta(incoming.caller_language).name}
          </p>

          <div className="mt-3">
            <AudioWaveform active tone="coral" bars={7} height={22} />
          </div>
        </div>

        <div className="relative grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleDecline}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--fm-coral-soft)] hover:bg-[var(--cfm-coral-edge)] text-[var(--fm-coral-ink)] font-bold py-4 text-sm cursor-pointer disabled:opacity-50"
          >
            <PhoneOff className="w-4 h-4" />
            Decline
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleAccept}
            className="inline-flex items-center justify-center gap-2 rounded-full home-btn-leaf font-bold py-4 text-sm cursor-pointer disabled:opacity-50"
          >
            <PhoneIncoming className="w-4 h-4" />
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
