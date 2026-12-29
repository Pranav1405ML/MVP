"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Gamepad2, Users, X } from "lucide-react";
import { api } from "@/lib/api";
import { GameInviteView, GameType } from "@/lib/types";
import { useApp } from "./AppContext";

const GAME_NAMES: Record<GameType, string> = {
  scribble: "Scribble (Draw & Guess)",
  guess_word: "Guess the Word",
  wordle: "Wordle Race",
  riddler: "Riddler",
  puzzler: "Puzzler",
};

export function IncomingGameBanner() {
  const { user } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [invite, setInvite] = useState<GameInviteView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || pathname.startsWith("/call/")) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const list = await api.listPendingGameInvites();
        if (cancelled) return;
        const first = list.find((inv) => pathname !== `/games/${inv.game_id}`);
        setInvite(first ?? null);
      } catch {
        // ignore transient polling errors
      }
    };

    void poll();
    const timer = setInterval(poll, 1800);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, pathname]);

  if (!user || !invite || pathname.startsWith("/call/")) return null;

  const handleJoin = async () => {
    setBusy(true);
    try {
      await api.joinGame(invite.game_id);
      setInvite(null);
      router.push(`/games/${invite.game_id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async () => {
    setBusy(true);
    try {
      await api.dismissGameInvite(invite.id);
      setInvite(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[var(--cfm-overlay)] backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-sm w-full rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-lavender-border)] p-8 shadow-[var(--shadow-lift)] text-center space-y-5 animate-warm-fade-up relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{
            background:
              "radial-gradient(circle at 50% 24%, var(--fm-lavender), transparent 65%)",
          }}
        />

        <div className="relative flex flex-col items-center">
          <div className="w-20 h-20 rounded-full bg-[var(--fm-lavender-deep)] text-white flex items-center justify-center shadow-md">
            <Gamepad2 className="w-9 h-9" />
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] border border-[var(--fm-sun-border)] text-xs font-bold">
            Family Game Invite
          </span>

          <h2 className="font-display text-2xl font-extrabold mt-2 text-[var(--fm-ink)]">
            {invite.inviter_name} invited you!
          </h2>
          <p className="text-sm font-bold text-[var(--fm-lavender-ink)] mt-1">
            {GAME_NAMES[invite.game_type] || invite.game_title}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--fm-muted)] mt-1">
            <Users className="w-3.5 h-3.5" />
            {invite.player_count} {invite.player_count === 1 ? "player" : "players"} in room
          </p>
        </div>

        <div className="relative grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDismiss()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--fm-cream-2)] hover:bg-[var(--fm-sand)] text-[var(--fm-ink-2)] font-bold py-3.5 text-sm cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            Later
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleJoin()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--fm-lavender-deep)] hover:opacity-95 text-white font-bold py-3.5 text-sm cursor-pointer disabled:opacity-50 shadow-md"
          >
            <Gamepad2 className="w-4 h-4" />
            Join Game
          </button>
        </div>

        <p className="relative text-[11px] text-[var(--fm-muted)]">
          Even if you tap Later, this invite stays in your Games page.
        </p>
      </div>
    </div>
  );
}
