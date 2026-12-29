"use client";

import React, { useState } from "react";
import { HelpCircle, Lightbulb, Puzzle, Send } from "lucide-react";
import { GameSessionView } from "@/lib/types";

interface FeedItem {
  user_id: string;
  user_name: string;
  text: string;
  correct?: boolean;
}

export function PuzzleRaceBoard({
  game,
  currentUserId,
  mode,
  onAction,
}: {
  game: GameSessionView;
  currentUserId: string;
  mode: "riddler" | "puzzler";
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}) {
  const st = game.state as {
    phase?: string;
    riddle?: string;
    kind?: string;
    category?: string;
    prompt?: string;
    scrambled?: string;
    answer?: string | null;
    answer_length?: number;
    hint?: string | null;
    hint_revealed?: boolean;
    solved_user_ids?: string[];
    feed?: FeedItem[];
  };

  const phase = st.phase || "playing";
  const isHost = game.host_user_id === currentUserId;
  const alreadySolved = (st.solved_user_ids || []).includes(currentUserId);
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed || busy || alreadySolved) return;
    setBusy(true);
    setGuess("");
    try {
      await onAction("submit_guess", { guess: trimmed });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div
        className={`rounded-[26px] border-2 p-6 space-y-4 text-center ${
          mode === "riddler"
            ? "bg-[var(--fm-sun-soft)]/70 border-[var(--fm-sun-border)]"
            : "bg-[var(--fm-lavender-soft)] border-[var(--fm-lavender-border)]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[var(--fm-border)] text-xs font-bold">
            {mode === "riddler" ? (
              <>
                <HelpCircle className="w-3.5 h-3.5 text-[var(--fm-sun-ink)]" />
                Riddle #{game.current_round}
              </>
            ) : (
              <>
                <Puzzle className="w-3.5 h-3.5 text-[var(--fm-lavender-deep)]" />
                {st.category || st.kind || `Puzzle #${game.current_round}`}
              </>
            )}
          </span>

          <div className="flex items-center gap-2">
            {!st.hint_revealed && phase === "playing" && (
              <button
                type="button"
                onClick={() => void onAction("reveal_hint")}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[var(--fm-border)] text-xs font-bold cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[var(--fm-sun-ink)]" />
                Reveal Hint
              </button>
            )}
            {(phase === "round_end" || isHost) && (
              <button
                type="button"
                onClick={() => void onAction("next_round")}
                className="px-4 py-1.5 rounded-full bg-[var(--fm-forest)] text-white text-xs font-bold cursor-pointer"
              >
                {game.current_round >= game.rounds_total ? "Finish Game" : "Next Round"}
              </button>
            )}
          </div>
        </div>

        <p className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fm-ink)] max-w-2xl mx-auto leading-snug">
          {mode === "riddler" ? st.riddle : st.prompt}
        </p>

        {mode === "puzzler" && st.scrambled && (
          <div className="inline-block px-6 py-3 rounded-[18px] bg-white border-2 border-[var(--fm-border)] font-display text-2xl sm:text-3xl font-extrabold tracking-widest text-[var(--fm-ink)]">
            {st.scrambled}
          </div>
        )}

        <div className="text-xs font-bold text-[var(--fm-muted)]">
          {phase === "round_end" && st.answer
            ? `Answer: ${st.answer.toUpperCase()}`
            : `Answer length: ${st.answer_length || 0} characters`}
        </div>

        {st.hint_revealed && st.hint && (
          <div className="max-w-md mx-auto rounded-[14px] bg-white/90 border border-[var(--fm-border)] px-4 py-2 text-xs font-semibold text-[var(--fm-ink-2)]">
            Hint: {st.hint}
          </div>
        )}
      </div>

      {/* Live Answers Feed + Input */}
      <div className="rounded-[22px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 space-y-3">
        <div className="space-y-2 max-h-52 overflow-y-auto">
          {(st.feed || []).length === 0 ? (
            <p className="text-xs text-[var(--fm-muted)]">
              Race to answer first for maximum points!
            </p>
          ) : (
            (st.feed || []).map((f, idx) => (
              <div
                key={idx}
                className={`rounded-[12px] px-3 py-2 text-xs ${
                  f.correct
                    ? "bg-[var(--fm-sage-soft)] text-[var(--fm-sage-ink)] font-bold"
                    : "bg-white border border-[var(--fm-border)]"
                }`}
              >
                {f.correct ? f.text : `${f.user_name}: ${f.text}`}
              </div>
            ))
          )}
        </div>

        {phase === "playing" && (
          <form onSubmit={handleSubmit} className="flex gap-2 pt-2 border-t border-[var(--fm-border)]">
            <input
              type="text"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              disabled={alreadySolved || busy}
              placeholder={alreadySolved ? "You got it!" : "Type your answer..."}
              className="flex-1 rounded-[14px] border border-[var(--fm-border)] bg-white px-4 py-2.5 text-sm font-semibold"
            />
            <button
              type="submit"
              disabled={alreadySolved || busy || !guess.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[14px] bg-[var(--fm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Answer
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
