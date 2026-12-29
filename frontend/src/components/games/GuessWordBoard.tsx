"use client";

import React, { useState } from "react";
import { Ban, Globe, Send, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { GameSessionView, LanguageCode } from "@/lib/types";

interface ClueItem {
  user_name: string;
  text: string;
}

interface FeedItem {
  user_id: string;
  user_name: string;
  text: string;
  correct?: boolean;
}

export function GuessWordBoard({
  game,
  currentUserId,
  viewerLanguage,
  onAction,
}: {
  game: GameSessionView;
  currentUserId: string;
  viewerLanguage: LanguageCode;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}) {
  const st = game.state as {
    phase?: string;
    giver_id?: string;
    giver_name?: string;
    category?: string;
    target_word?: string | null;
    forbidden?: string[];
    masked_word?: string;
    clues?: ClueItem[];
    solved_user_ids?: string[];
    feed?: FeedItem[];
  };

  const isGiver = st.giver_id === currentUserId;
  const isHost = game.host_user_id === currentUserId;
  const phase = st.phase || "clueing";
  const alreadySolved = (st.solved_user_ids || []).includes(currentUserId);

  const [clueInput, setClueInput] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [translatedClues, setTranslatedClues] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const handleClueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = clueInput.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      await onAction("submit_clue", { clue: text });
      setClueInput("");
    } finally {
      setBusy(false);
    }
  };

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = guessInput.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      await onAction("submit_guess", { guess: text });
      setGuessInput("");
    } finally {
      setBusy(false);
    }
  };

  const handleTranslateClue = async (idx: number, text: string) => {
    try {
      const res = await api.voiceTurn({
        speaker_role: "caller",
        speaker_name: "Clue",
        text,
        source_language: "en-IN",
        target_language: viewerLanguage,
        include_tts: false,
      });
      setTranslatedClues((prev) => ({ ...prev, [idx]: res.translated_text }));
    } catch {
      // ignore translation fallback errors
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[22px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] text-xs font-bold mb-1">
            Category: {st.category || "Family"}
          </span>
          <p className="text-sm text-[var(--fm-ink-2)]">
            Clue Giver: <strong>{st.giver_name}</strong>
          </p>
        </div>

        {(phase === "round_end" || isHost) && (
          <button
            type="button"
            onClick={() => void onAction("next_round")}
            className="px-4 py-2 rounded-full bg-[var(--fm-forest)] text-white text-xs font-bold cursor-pointer"
          >
            {game.current_round >= game.rounds_total ? "Finish Game" : "Next Round"}
          </button>
        )}
      </div>

      {/* Clue Giver Card vs Guesser Mask */}
      {isGiver || phase === "round_end" ? (
        <div className="rounded-[24px] bg-[var(--fm-peach)]/70 border-2 border-[var(--fm-coral-border)] p-6 space-y-3 text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-coral-ink)]">
            {phase === "round_end" ? "Secret Word Revealed" : "Describe this word without using the forbidden words"}
          </div>
          <div className="font-display text-3xl font-extrabold uppercase tracking-wider text-[var(--fm-ink)]">
            {st.target_word}
          </div>
          {st.forbidden && st.forbidden.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {st.forbidden.map((word) => (
                <span
                  key={word}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[var(--fm-coral-border)] text-xs font-bold text-[var(--fm-coral-deep)]"
                >
                  <Ban className="w-3 h-3" />
                  {word}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[24px] bg-[var(--fm-lavender-soft)] border-2 border-[var(--fm-lavender-border)] p-6 text-center space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-lavender-ink)]">
            Guess the Secret Word
          </div>
          <div className="font-display text-3xl font-extrabold tracking-[0.35em] text-[var(--fm-ink)]">
            {st.masked_word}
          </div>
        </div>
      )}

      {/* Clues & Guesses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--fm-coral)]" />
            Clues ({(st.clues || []).length})
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {(st.clues || []).length === 0 ? (
              <p className="text-xs text-[var(--fm-muted)]">
                Waiting for {st.giver_name} to send a clue...
              </p>
            ) : (
              (st.clues || []).map((c, idx) => (
                <div
                  key={idx}
                  className="rounded-[14px] bg-white border border-[var(--fm-border)] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--fm-ink)]">
                      {c.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleTranslateClue(idx, c.text)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--fm-forest)] cursor-pointer shrink-0"
                    >
                      <Globe className="w-3 h-3" />
                      Translate
                    </button>
                  </div>
                  {translatedClues[idx] && (
                    <p className="text-xs text-[var(--fm-coral-ink)] font-semibold">
                      {translatedClues[idx]}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {isGiver && phase !== "round_end" && (
            <form onSubmit={handleClueSubmit} className="flex gap-2 pt-2 border-t border-[var(--fm-border)]">
              <input
                type="text"
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value)}
                placeholder="Write a helpful clue..."
                className="flex-1 rounded-[12px] border border-[var(--fm-border)] bg-white px-3 py-2 text-xs font-semibold"
              />
              <button
                type="submit"
                disabled={busy || !clueInput.trim()}
                className="px-4 py-2 rounded-[12px] bg-[var(--fm-coral)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Send Clue
              </button>
            </form>
          )}
        </div>

        <div className="rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2 max-h-56 overflow-y-auto">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)]">
              Live Guesses
            </div>
            {(st.feed || []).length === 0 ? (
              <p className="text-xs text-[var(--fm-muted)]">No guesses yet.</p>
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

          {(!isGiver || game.players.length === 1) && phase !== "round_end" && (
            <form onSubmit={handleGuessSubmit} className="flex gap-2 pt-2 border-t border-[var(--fm-border)]">
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                disabled={alreadySolved || busy}
                placeholder={
                  alreadySolved
                    ? "Solved!"
                    : game.players.length === 1
                      ? "Test guess..."
                      : "Guess the word..."
                }
                className="flex-1 rounded-[12px] border border-[var(--fm-border)] bg-white px-3 py-2 text-xs font-semibold"
              />
              <button
                type="submit"
                disabled={alreadySolved || busy || !guessInput.trim()}
                className="px-4 py-2 rounded-[12px] bg-[var(--fm-forest)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
