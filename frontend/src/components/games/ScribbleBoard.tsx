"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, Lightbulb, Palette, Send, Sparkles, Trash2 } from "lucide-react";
import { GameSessionView } from "@/lib/types";

interface StrokePoint {
  0: number;
  1: number;
}

interface ScribbleStroke {
  color: string;
  width: number;
  points: StrokePoint[];
}

interface FeedItem {
  user_id: string;
  user_name: string;
  text: string;
  correct?: boolean;
}

const BRUSH_COLORS = [
  "#2B221D",
  "#F47B62",
  "#355C46",
  "#6E54B3",
  "#1C476B",
  "#E6A817",
];

export function ScribbleBoard({
  game,
  currentUserId,
  onAction,
  onLiveStroke,
  liveStrokes,
}: {
  game: GameSessionView;
  currentUserId: string;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
  onLiveStroke?: (stroke: ScribbleStroke) => void;
  liveStrokes: ScribbleStroke[];
}) {
  const st = game.state as {
    phase?: string;
    drawer_id?: string;
    drawer_name?: string;
    word_choices?: string[];
    secret_word?: string | null;
    masked_word?: string;
    word_length?: number;
    strokes?: ScribbleStroke[];
    solved_user_ids?: string[];
    feed?: FeedItem[];
  };

  const isDrawer = st.drawer_id === currentUserId;
  const isHost = game.host_user_id === currentUserId;
  const phase = st.phase || "choosing";
  const alreadySolved = (st.solved_user_ids || []).includes(currentUserId);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activePointsRef = useRef<[number, number][]>([]);
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushWidth, setBrushWidth] = useState(5);
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);

  // Redraw strokes whenever persisted or live WS strokes update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#FFFBF4";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const allStrokes = [...(st.strokes || []), ...liveStrokes];
    for (const s of allStrokes) {
      if (!s.points || s.points.length === 0) continue;
      ctx.strokeStyle = s.color || "#2B221D";
      ctx.lineWidth = s.width || 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(s.points[0][0], s.points[0][1]);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i][0], s.points[i][1]);
      }
      if (s.points.length === 1) {
        ctx.lineTo(s.points[0][0] + 0.5, s.points[0][1] + 0.5);
      }
      ctx.stroke();
    }
  }, [st.strokes, liveStrokes]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * canvas.height);
    return [x, y];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || phase !== "drawing") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    activePointsRef.current = [getCoords(e)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isDrawer || phase !== "drawing") return;
    const pt = getCoords(e);
    const prevPts = activePointsRef.current;
    const prev = prevPts[prevPts.length - 1];
    prevPts.push(pt);

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && prev) {
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = brushWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(pt[0], pt[1]);
      ctx.stroke();
    }
  };

  const finishStroke = async () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = activePointsRef.current;
    activePointsRef.current = [];
    if (pts.length === 0) return;

    const stroke: ScribbleStroke = {
      color: brushColor,
      width: brushWidth,
      points: pts,
    };
    onLiveStroke?.(stroke);
    await onAction("draw_stroke", { stroke }).catch(() => {});
  };

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setGuess("");
    try {
      await onAction("submit_guess", { guess: trimmed });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Round Header Banner */}
      <div className="rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold text-[var(--fm-muted)]">
            Drawer: <strong className="text-[var(--fm-ink)]">{st.drawer_name}</strong>
          </span>
          <div className="font-display text-xl font-extrabold tracking-widest text-[var(--fm-ink)] mt-0.5">
            {isDrawer || phase === "round_end"
              ? (st.secret_word || "Picking a word...").toUpperCase()
              : st.masked_word || (phase === "choosing" ? "Choosing word..." : "")}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isDrawer || isHost) && phase === "drawing" && (
            <button
              type="button"
              onClick={() => void onAction("reveal_hint")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] border border-[var(--fm-sun-border)] text-xs font-bold cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              Hint
            </button>
          )}
          {(phase === "round_end" || isHost) && (
            <button
              type="button"
              onClick={() => void onAction("next_round")}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[var(--fm-forest)] text-white text-xs font-bold cursor-pointer"
            >
              {game.current_round >= game.rounds_total ? "Finish Game" : "Next Round"}
            </button>
          )}
        </div>
      </div>

      {/* Word Choices for Drawer */}
      {isDrawer && phase === "choosing" && (
        <div className="rounded-[24px] bg-[var(--fm-peach)]/70 border-2 border-[var(--fm-coral-border)] p-6 text-center space-y-4">
          <p className="font-display text-lg font-bold text-[var(--fm-ink)]">
            Pick a word to draw:
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {(st.word_choices || []).map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => void onAction("choose_word", { word })}
                className="px-5 py-2.5 rounded-full bg-white hover:bg-[var(--fm-coral)] hover:text-white border-2 border-[var(--fm-coral-border)] font-bold text-sm capitalize cursor-pointer transition-colors"
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Canvas + Guess Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-2.5">
          <div className="rounded-[22px] border-2 border-[var(--fm-border)] bg-[#FFFBF4] overflow-hidden shadow-sm">
            <canvas
              ref={canvasRef}
              width={720}
              height={420}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => void finishStroke()}
              onPointerCancel={() => void finishStroke()}
              className={`w-full h-auto block touch-none ${
                isDrawer && phase === "drawing" ? "cursor-crosshair" : "cursor-default"
              }`}
            />
          </div>

          {isDrawer && phase === "drawing" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[var(--fm-cream)] border border-[var(--fm-border)] px-3.5 py-2">
              <div className="flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[var(--fm-muted)] mr-1" />
                {BRUSH_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBrushColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                      brushColor === c ? "border-black scale-110" : "border-white"
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setBrushColor("#FFFBF4")}
                  className={`ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                    brushColor === "#FFFBF4"
                      ? "bg-[var(--fm-ink)] text-white"
                      : "bg-white text-[var(--fm-ink-2)]"
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Erase
                </button>
              </div>

              <div className="flex items-center gap-2">
                {[3, 6, 12].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setBrushWidth(w)}
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border cursor-pointer ${
                      brushWidth === w
                        ? "bg-[var(--fm-coral)] text-white border-[var(--fm-coral)]"
                        : "bg-white border-[var(--fm-border)]"
                    }`}
                  >
                    {w === 3 ? "Thin" : w === 6 ? "Med" : "Bold"}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void onAction("clear_canvas")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[var(--fm-border)] text-xs font-bold text-[var(--fm-coral-deep)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Guesses Panel */}
        <div className="lg:col-span-4 rounded-[22px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 flex flex-col justify-between min-h-[280px] max-h-[450px]">
          <div className="space-y-2 overflow-y-auto pr-1 flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--fm-coral)]" />
              Guesses
            </div>
            {(st.feed || []).length === 0 ? (
              <p className="text-xs text-[var(--fm-muted)] py-4">
                No guesses yet — jump in!
              </p>
            ) : (
              (st.feed || []).map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-[12px] px-3 py-2 text-xs ${
                    item.correct
                      ? "bg-[var(--fm-sage-soft)] text-[var(--fm-sage-ink)] font-bold"
                      : "bg-white border border-[var(--fm-border)]"
                  }`}
                >
                  {item.correct ? (
                    item.text
                  ) : (
                    <span>
                      <strong>{item.user_name}:</strong> {item.text}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          {(!isDrawer || game.players.length === 1) && phase === "drawing" && (
            <form onSubmit={handleGuessSubmit} className="flex gap-2 pt-3 border-t border-[var(--fm-border)]">
              <input
                type="text"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                disabled={alreadySolved || busy}
                placeholder={
                  alreadySolved
                    ? "You solved it!"
                    : game.players.length === 1
                      ? "Test your guess..."
                      : "Type your guess..."
                }
                className="flex-1 min-w-0 rounded-[12px] border border-[var(--fm-border)] bg-white px-3 py-2 text-xs font-semibold"
              />
              <button
                type="submit"
                disabled={alreadySolved || busy || !guess.trim()}
                className="px-3 py-2 rounded-[12px] bg-[var(--fm-coral)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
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
