"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PhoneIncoming, PhoneOff } from "lucide-react";
import { api } from "@/lib/api";
import { getLanguageMeta } from "@/lib/languages";
import { CallSession } from "@/lib/types";
import { useApp } from "./AppContext";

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
      className="fixed inset-0 z-50 bg-[var(--cfm-overlay)] backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-sm w-full rounded-[14px] bg-[var(--cfm-paper)] border-2 border-[var(--cfm-coral)] p-6 shadow-2xl text-center space-y-5 animate-gentle-pulse">
        <div className="w-16 h-16 mx-auto rounded-full bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral)] flex items-center justify-center">
          <PhoneIncoming className="w-8 h-8" />
        </div>

        <div>
          <div className="text-xs font-bold text-[var(--cfm-coral)]">
            Incoming Call
          </div>
          <h2 className="font-display text-2xl font-bold mt-1">
            {incoming.caller_name}
          </h2>
          <p className="text-xs text-[var(--cfm-navy-muted)] mt-1">
            Speaks {getLanguageMeta(incoming.caller_language).name}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleDecline}
            className="inline-flex items-center justify-center gap-2 rounded-[12px] bg-[var(--cfm-coral-soft)] hover:bg-[var(--cfm-coral-edge)] text-[var(--cfm-coral-danger)] font-bold py-3.5 text-sm cursor-pointer disabled:opacity-50"
          >
            <PhoneOff className="w-4 h-4" />
            Decline
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleAccept}
            className="inline-flex items-center justify-center gap-2 rounded-[12px] bg-[var(--cfm-sage)] hover:bg-[var(--cfm-sage-hover)] text-white font-bold py-3.5 text-sm shadow-sm cursor-pointer disabled:opacity-50"
          >
            <PhoneIncoming className="w-4 h-4" />
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
