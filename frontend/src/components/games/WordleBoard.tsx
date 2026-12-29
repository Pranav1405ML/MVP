"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { GameSessionView } from "@/lib/types";

type TileMark = "correct" | "present" | "absent";

interface WordleBoardState {
  guesses: Array<{ word: string; marks: TileMark[] }>;
  solved: boolean;
  finished: boolean;
  score_awarded: number;
}

const KEY_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "BACK"],
];

export function WordleBoard({
  game,
  currentUserId,
  onAction,
}: {
  game: GameSessionView;
  currentUserId: string;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}) {
  const st = game.state as {
    phase?: string;
    secret_word?: string | null;
    my_board?: WordleBoardState;
    progress?: Record<
      string,
      {
        emoji_rows: TileMark[][];
        guesses_used: number;
        solved: boolean;
        finished: boolean;
      }
    >;
  };

  const board = st.my_board || {
    guesses: [],
    solved: false,
    finished: false,
    score_awarded: 0,
  };
  const phase = st.phase || "playing";
  const isHost = game.host_user_id === currentUserId;
  const canType = phase === "playing" && !board.finished;

  const [currentGuess, setCurrentGuess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submitWord = useCallback(async () => {
    if (!canType || currentGuess.length !== 5 || submitting) return;
    setSubmitting(true);
    try {
      await onAction("submit_guess", { word: currentGuess });
      setCurrentGuess("");
    } finally {
      setSubmitting(false);
    }
  }, [canType, currentGuess, onAction, submitting]);

  const handleKey = useCallback(
    (key: string) => {
      if (!canType) return;
      if (key === "ENTER") {
        void submitWord();
      } else if (key === "BACK" || key === "BACKSPACE") {
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        setCurrentGuess((prev) => prev + key);
      }
    },
    [canType, currentGuess.length, submitWord]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Enter") {
        handleKey("ENTER");
      } else if (e.key === "Backspace") {
        handleKey("BACK");
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        handleKey(e.key.toUpperCase());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleKey]);

  // Track best color per letter for on-screen keyboard
  const keyColors: Record<string, TileMark> = {};
  for (const g of board.guesses) {
    g.word.split("").forEach((ch, idx) => {
      const m = g.marks[idx];
      const existing = keyColors[ch];
      if (m === "correct") keyColors[ch] = "correct";
      else if (m === "present" && existing !== "correct") keyColors[ch] = "present";
      else if (!existing) keyColors[ch] = "absent";
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] px-4 py-3">
        <div className="text-sm font-bold text-[var(--fm-ink)]">
          {phase === "round_end" && st.secret_word
            ? `Secret word: ${st.secret_word}`
            : board.solved
              ? `Solved in ${board.guesses.length}/6! Waiting for family...`
              : board.finished
                ? "Out of guesses — waiting for family..."
                : "Guess the same 5-letter word in 6 tries"}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main 6x5 Wordle Grid + Keyboard */}
        <div className="lg:col-span-7 flex flex-col items-center space-y-4">
          <div className="grid grid-rows-6 gap-2">
            {Array.from({ length: 6 }).map((_, rIdx) => {
              const saved = board.guesses[rIdx];
              const isCurrent = rIdx === board.guesses.length && canType;
              const letters = saved
                ? saved.word.split("")
                : isCurrent
                  ? currentGuess.padEnd(5, " ").split("")
                  : [" ", " ", " ", " ", " "];

              return (
                <div key={rIdx} className="grid grid-cols-5 gap-2">
                  {letters.map((ch, cIdx) => {
                    const mark = saved?.marks[cIdx];
                    const tileStyle =
                      mark === "correct"
                        ? "bg-[#355C46] text-white border-[#355C46]"
                        : mark === "present"
                          ? "bg-[#E6A817] text-white border-[#E6A817]"
                          : mark === "absent"
                            ? "bg-[#78665B] text-white border-[#78665B]"
                            : ch.trim()
                              ? "bg-white border-[var(--fm-ink)] text-[var(--fm-ink)]"
                              : "bg-[var(--fm-cream)] border-[var(--fm-border)] text-[var(--fm-ink)]";
                    return (
                      <div
                        key={cIdx}
                        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-[12px] border-2 flex items-center justify-center font-display text-2xl font-extrabold uppercase ${tileStyle}`}
                      >
                        {ch.trim()}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5 w-full max-w-md">
            {KEY_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1">
                {row.map((key) => {
                  const mark = keyColors[key];
                  const bg =
                    mark === "correct"
                      ? "bg-[#355C46] text-white"
                      : mark === "present"
                        ? "bg-[#E6A817] text-white"
                        : mark === "absent"
                          ? "bg-[#A8998E] text-white"
                          : "bg-white text-[var(--fm-ink)] border border-[var(--fm-border)]";
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canType}
                      onClick={() => handleKey(key)}
                      className={`h-10 ${
                        key === "ENTER" || key === "BACK"
                          ? "px-2.5 text-[11px]"
                          : "flex-1 max-w-[38px] text-xs"
                      } rounded-[10px] font-bold cursor-pointer disabled:opacity-50 ${bg}`}
                    >
                      {key === "BACK" ? <Delete className="w-4 h-4 mx-auto" /> : key}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Live Family Tile Progress Strip */}
        <div className="lg:col-span-5 rounded-[22px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)]">
            Live Family Progress
          </div>
          <div className="space-y-3">
            {game.players.map((p) => {
              const prog = st.progress?.[p.user_id];
              return (
                <div
                  key={p.user_id}
                  className="rounded-[14px] bg-white border border-[var(--fm-border)] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{p.user_name}</span>
                    <span className="text-[var(--fm-muted)]">
                      {prog?.solved
                        ? `Solved (${prog.guesses_used}/6)`
                        : prog?.finished
                          ? "Finished (6/6)"
                          : `${prog?.guesses_used || 0}/6`}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {(prog?.emoji_rows || []).map((row, idx) => (
                      <div key={idx} className="flex gap-1">
                        {row.map((m, cIdx) => (
                          <span
                            key={cIdx}
                            className={`w-4 h-4 rounded-[4px] ${
                              m === "correct"
                                ? "bg-[#355C46]"
                                : m === "present"
                                  ? "bg-[#E6A817]"
                                  : "bg-[#B8ACA2]"
                            }`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
