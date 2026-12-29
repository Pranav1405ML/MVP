"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Crown,
  Gamepad2,
  Play,
  RotateCcw,
  Users,
} from "lucide-react";
import { api, getWsBase } from "@/lib/api";
import { GameSessionView, GameType } from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { ScribbleBoard } from "@/components/games/ScribbleBoard";
import { GuessWordBoard } from "@/components/games/GuessWordBoard";
import { WordleBoard } from "@/components/games/WordleBoard";
import { PuzzleRaceBoard } from "@/components/games/PuzzleRaceBoard";

interface LiveStroke {
  color: string;
  width: number;
  points: { 0: number; 1: number }[];
}

export default function GameRoomPage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params?.gameId || "";
  const { user } = useApp();

  const [game, setGame] = useState<GameSessionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [liveStrokes, setLiveStrokes] = useState<LiveStroke[]>([]);
  const [nextGameType, setNextGameType] = useState<GameType>("scribble");

  const wsRef = useRef<WebSocket | null>(null);
  const syncRef = useRef<(() => Promise<void>) | null>(null);
  const lastVersionRef = useRef(0);

  useEffect(() => {
    if (!user || !gameId) return;
    let cancelled = false;
    const sync = async () => {
      try {
        const res = await api.syncGame(gameId);
        if (cancelled) return;
        setGame(res);
        setError(null);
        if (res.version !== lastVersionRef.current) {
          lastVersionRef.current = res.version;
          setLiveStrokes([]);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load game room."
          );
        }
      }
    };

    syncRef.current = sync;
    void sync();
    const timer = setInterval(() => void sync(), 850);
    return () => {
      cancelled = true;
      syncRef.current = null;
      clearInterval(timer);
    };
  }, [user, gameId]);

  // Connect WebSocket room for instant game refreshes + live Scribble strokes
  const roomId = game?.room_id;
  useEffect(() => {
    if (!user || !roomId) return;
    let closed = false;
    const ws = new WebSocket(`${getWsBase()}/ws/game/${encodeURIComponent(roomId)}`);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      if (closed) return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "game-sync" || msg.type === "game-peer-joined") {
          void syncRef.current?.();
        } else if (msg.type === "scribble-stroke" && msg.stroke) {
          setLiveStrokes((prev) => [...prev, msg.stroke]);
        }
      } catch {
        // ignore parse errors
      }
    };

    return () => {
      closed = true;
      ws.close();
      wsRef.current = null;
    };
  }, [user, roomId]);

  const notifyPeers = (payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const handleAction = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    if (!game) return;
    setActionError(null);
    try {
      const updated = await api.performGameAction(game.id, action, payload);
      setGame(updated);
      lastVersionRef.current = updated.version;
      setLiveStrokes([]);
      notifyPeers({ type: "game-sync" });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed.");
      throw err;
    }
  };

  const handleStart = async () => {
    if (!game || starting) return;
    setStarting(true);
    setActionError(null);
    try {
      const updated = await api.startGame(game.id);
      setGame(updated);
      notifyPeers({ type: "game-sync" });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not start game.");
    } finally {
      setStarting(false);
    }
  };

  const handleRestart = async (overrideType?: GameType) => {
    if (!game) return;
    setActionError(null);
    try {
      const updated = await api.restartGame(game.id, {
        game_type: overrideType || game.game_type,
        rounds_total: game.rounds_total,
      });
      setGame(updated);
      lastVersionRef.current = updated.version;
      setLiveStrokes([]);
      notifyPeers({ type: "game-sync" });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not restart.");
    }
  };

  if (error) {
    return (
      <div className="max-w-md mx-auto rounded-[24px] bg-[var(--fm-paper)] border border-[var(--fm-border)] p-8 text-center space-y-4">
        <p className="font-bold">{error}</p>
        <Link
          href="/games"
          className="inline-block px-5 py-2.5 rounded-full bg-[var(--fm-coral)] text-white text-sm font-bold"
        >
          Back to Games
        </Link>
      </div>
    );
  }

  if (!game || !user) {
    return (
      <div className="h-72 rounded-[24px] bg-[var(--fm-paper)] border border-[var(--fm-border)] animate-pulse" />
    );
  }

  const isHost = game.host_user_id === user.id;
  const isJoined = game.players.some((p) => p.user_id === user.id);
  const rankedPlayers = [...game.players].sort((a, b) => b.score - a.score);

  return (
    <div className="space-y-5 animate-warm-fade-up">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/games"
          className="inline-flex items-center gap-2 text-sm font-bold text-[var(--fm-muted)] hover:text-[var(--fm-ink)]"
        >
          <ArrowLeft className="w-4 h-4" />
          All Games
        </Link>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-[var(--fm-paper)] border border-[var(--fm-border)] text-xs font-bold">
            {game.title}
          </span>
          {game.status === "active" && (
            <span className="px-3 py-1 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] border border-[var(--fm-sun-border)] text-xs font-bold">
              Round {game.current_round} / {game.rounds_total}
            </span>
          )}
        </div>
      </div>

      {/* Live Scoreboard Strip */}
      <div className="flex flex-wrap gap-2.5">
        {game.players.map((p) => (
          <div
            key={p.user_id}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-paper)] border border-[var(--fm-border)] px-4 py-1.5 text-xs font-bold shadow-xs"
          >
            {p.user_id === game.host_user_id && (
              <Crown className="w-3.5 h-3.5 text-[var(--fm-sun-ink)]" />
            )}
            <span>{p.user_name}</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--fm-peach)] text-[var(--fm-coral-ink)]">
              {p.score} pts
            </span>
          </div>
        ))}
      </div>

      {actionError && (
        <div className="rounded-[14px] bg-[var(--fm-peach)] border border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] px-4 py-2.5 text-xs font-bold">
          {actionError}
        </div>
      )}

      {/* Not Joined Yet (e.g., opened direct link) */}
      {!isJoined && game.status !== "finished" && (
        <div className="rounded-[24px] bg-[var(--fm-paper)] border-2 border-[var(--fm-lavender-border)] p-6 text-center space-y-4">
          <h2 className="font-display text-2xl font-bold">
            Ready to join {game.title}?
          </h2>
          <button
            type="button"
            onClick={() => void api.joinGame(game.id).then(setGame)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--fm-lavender-deep)] text-white text-sm font-bold cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" />
            Join Room
          </button>
        </div>
      )}

      {/* Waiting Lobby */}
      {game.status === "waiting" && isJoined && (
        <div className="rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-border)] p-7 shadow-[var(--shadow-card)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
                Game Lobby • {game.title}
              </h1>
              <p className="text-sm text-[var(--fm-muted)] mt-1">
                {game.players.length >= 2
                  ? `${game.players.length} players ready! Host can start anytime while others join.`
                  : "Waiting for at least 1 more family member to accept their invite..."}
              </p>
            </div>

            {isHost && (
              <button
                type="button"
                disabled={starting || game.players.length < 1}
                onClick={() => void handleStart()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--fm-coral)] hover:bg-[var(--fm-coral-hover)] text-white text-sm font-bold cursor-pointer disabled:opacity-50 shadow-[var(--shadow-coral)]"
              >
                <Play className="w-4 h-4" />
                {starting
                  ? "Starting..."
                  : game.players.length < 2
                    ? "Start Solo"
                    : "Start Game"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[var(--fm-forest)]" />
                Joined Players ({game.players.length})
              </div>
              {game.players.map((p) => (
                <div
                  key={p.user_id}
                  className="rounded-[12px] bg-white border border-[var(--fm-border)] px-3.5 py-2 text-sm font-bold flex items-center justify-between"
                >
                  <span>{p.user_name}</span>
                  <span className="text-xs text-[var(--fm-forest)]">
                    {p.user_id === game.host_user_id ? "Host" : "Ready"}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-[20px] bg-[var(--fm-cream)] border border-[var(--fm-border)] p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)]">
                Sent Invites ({game.invites.length})
              </div>
              {game.invites.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-[12px] bg-white border border-[var(--fm-border)] px-3.5 py-2 text-sm flex items-center justify-between"
                >
                  <span className="font-semibold">{inv.invitee_name}</span>
                  <span className="text-xs font-bold capitalize text-[var(--fm-muted)]">
                    {inv.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Game Board */}
      {game.status === "active" && isJoined && (
        <div className="rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-border)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
          {game.game_type === "scribble" && (
            <ScribbleBoard
              game={game}
              currentUserId={user.id}
              onAction={handleAction}
              liveStrokes={liveStrokes}
              onLiveStroke={(stroke) => notifyPeers({ type: "scribble-stroke", stroke })}
            />
          )}
          {game.game_type === "guess_word" && (
            <GuessWordBoard
              game={game}
              currentUserId={user.id}
              viewerLanguage={user.preferred_language}
              onAction={handleAction}
            />
          )}
          {game.game_type === "wordle" && (
            <WordleBoard
              game={game}
              currentUserId={user.id}
              onAction={handleAction}
            />
          )}
          {(game.game_type === "riddler" || game.game_type === "puzzler") && (
            <PuzzleRaceBoard
              game={game}
              currentUserId={user.id}
              mode={game.game_type}
              onAction={handleAction}
            />
          )}
        </div>
      )}

      {/* Finished Podium */}
      {game.status === "finished" && (
        <div className="max-w-xl mx-auto rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-sun-border)] p-8 text-center space-y-6 shadow-[var(--shadow-lift)]">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] flex items-center justify-center">
            <Crown className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold">
              Game Complete!
            </h1>
            <p className="text-sm text-[var(--fm-muted)] mt-1">
              {rankedPlayers[0]?.user_name} takes the lead with {rankedPlayers[0]?.score} points!
            </p>
          </div>

          <div className="space-y-2 text-left">
            {rankedPlayers.map((p, idx) => (
              <div
                key={p.user_id}
                className={`rounded-[16px] px-4 py-3 border flex items-center justify-between font-bold text-sm ${
                  idx === 0
                    ? "bg-[var(--fm-sun-soft)] border-[var(--fm-sun-border)]"
                    : "bg-[var(--fm-cream)] border-[var(--fm-border)]"
                }`}
              >
                <span>
                  #{idx + 1} {p.user_name}
                </span>
                <span>{p.score} pts</span>
              </div>
            ))}
          </div>

          {isHost ? (
            <div className="space-y-3 pt-2 border-t border-[var(--fm-border)]">
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRestart(game.game_type)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--fm-coral)] text-white text-sm font-bold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <div className="inline-flex items-center gap-2">
                  <select
                    value={nextGameType}
                    onChange={(e) => setNextGameType(e.target.value as GameType)}
                    className="rounded-full border border-[var(--fm-border)] bg-white px-4 py-2 text-xs font-bold"
                  >
                    <option value="scribble">Scribble</option>
                    <option value="guess_word">Guess the Word</option>
                    <option value="wordle">Wordle</option>
                    <option value="riddler">Riddler</option>
                    <option value="puzzler">Puzzler</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleRestart(nextGameType)}
                    className="px-4 py-2 rounded-full bg-[var(--fm-forest)] text-white text-xs font-bold cursor-pointer"
                  >
                    Switch Game
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Link
              href="/games"
              className="inline-block px-6 py-3 rounded-full bg-[var(--fm-coral)] text-white text-sm font-bold"
            >
              Back to Games
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
