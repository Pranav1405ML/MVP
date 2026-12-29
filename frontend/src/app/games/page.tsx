"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  Gamepad2,
  Grid3X3,
  HelpCircle,
  MessageCircleQuestion,
  Paintbrush,
  Play,
  Puzzle,
  Send,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  FamilyMember,
  GameInviteView,
  GameSessionView,
  GameType,
} from "@/lib/types";
import { useApp } from "@/components/AppContext";

const GAME_CATALOG: Array<{
  type: GameType;
  name: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
  border: string;
}> = [
  {
    type: "scribble",
    name: "Scribble",
    tagline: "Draw on the canvas while family guesses the word live.",
    icon: Paintbrush,
    bg: "#FFE1D1",
    border: "#F3BCA0",
  },
  {
    type: "guess_word",
    name: "Guess the Word",
    tagline: "Give clever clues without saying the forbidden words.",
    icon: MessageCircleQuestion,
    bg: "#FFEAAC",
    border: "#E9C862",
  },
  {
    type: "wordle",
    name: "Wordle",
    tagline: "Race to crack the same 5-letter word in 6 guesses.",
    icon: Grid3X3,
    bg: "#DCEBD0",
    border: "#9EBF85",
  },
  {
    type: "riddler",
    name: "Riddler",
    tagline: "Solve fun family riddles fastest to climb the leaderboard.",
    icon: HelpCircle,
    bg: "#CBE4F9",
    border: "#A2CDF2",
  },
  {
    type: "puzzler",
    name: "Puzzler",
    tagline: "Decode word scrambles, emoji phrases, and classic sayings.",
    icon: Puzzle,
    bg: "#DDD3F5",
    border: "#C1B1E8",
  },
];

export default function GamesHubPage() {
  const { user } = useApp();
  const router = useRouter();

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [invites, setInvites] = useState<GameInviteView[]>([]);
  const [games, setGames] = useState<GameSessionView[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedGame, setSelectedGame] = useState<GameType>("scribble");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [roundsTotal, setRoundsTotal] = useState(3);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchAll = async () => {
      try {
        const [famList, invList, gameList] = await Promise.all([
          api.listFamily(),
          api.listGameInvites(),
          api.listGames(),
        ]);
        if (cancelled) return;
        setMembers(famList);
        setInvites(invList);
        setGames(gameList);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load games.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchAll();
    const timer = setInterval(() => void fetchAll(), 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user]);

  const toggleMember = (id: string) => {
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMembers.length === 0 || creating) {
      setError("Pick at least 1 family member to invite (2+ total players).");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const session = await api.createGame({
        game_type: selectedGame,
        member_ids: selectedMembers,
        rounds_total: roundsTotal,
      });
      router.push(`/games/${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create game.");
    } finally {
      setCreating(false);
    }
  };

  const handleCreateSolo = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const session = await api.createGame({
        game_type: selectedGame,
        member_ids: [],
        rounds_total: roundsTotal,
      });
      router.push(`/games/${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start solo game.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinInvite = async (gameId: string) => {
    try {
      await api.joinGame(gameId);
      router.push(`/games/${gameId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join game.");
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    try {
      await api.declineGameInvite(inviteId);
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    } catch {
      // ignore
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-7 animate-warm-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--fm-lavender-ink)]">
            <Gamepad2 className="w-3.5 h-3.5 text-[var(--fm-lavender-deep)]" />
            2+ Player Family Fun
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
            Family Mini Games
          </h1>
          <p className="text-sm text-[var(--fm-muted)]">
            Invite 1, 2, or more family members—their screen pops open with an invite, or they can join here anytime.
          </p>
        </div>
      </div>

      {/* Missed / Pending Invites Inbox */}
      {invites.length > 0 && (
        <section className="rounded-[24px] bg-[var(--fm-lavender-soft)] border-2 border-[var(--fm-lavender-border)] p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-[var(--fm-lavender-ink)]">
            <Bell className="w-5 h-5" />
            Game Invites ({invites.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="rounded-[18px] bg-white border border-[var(--fm-border)] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--fm-ink)] truncate">
                    {inv.inviter_name} invited you to {inv.game_title}
                  </div>
                  <div className="text-xs text-[var(--fm-muted)] mt-0.5">
                    {inv.player_count} {inv.player_count === 1 ? "player" : "players"} in room •{" "}
                    {inv.game_status === "active" ? "In progress" : "Waiting in lobby"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDeclineInvite(inv.id)}
                    className="p-2 rounded-full bg-[var(--fm-cream)] border border-[var(--fm-border)] text-[var(--fm-muted)] cursor-pointer"
                    title="Decline invite"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleJoinInvite(inv.game_id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--fm-lavender-deep)] text-white text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Join
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create New Multiplayer Room */}
      <form
        onSubmit={handleCreateGame}
        className="rounded-[28px] bg-[var(--fm-paper)] border-2 border-[var(--fm-border)] p-6 shadow-[var(--shadow-card)] space-y-6"
      >
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[var(--fm-ink)]">
            1. Choose a Game
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {GAME_CATALOG.map((g) => {
              const Icon = g.icon;
              const active = selectedGame === g.type;
              return (
                <button
                  key={g.type}
                  type="button"
                  onClick={() => setSelectedGame(g.type)}
                  className={`rounded-[22px] border-2 p-4 text-left space-y-2 cursor-pointer transition-all ${
                    active ? "ring-2 ring-[var(--fm-ink)] scale-[1.01]" : "opacity-90 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: g.bg, borderColor: g.border }}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-6 h-6 text-[var(--fm-ink)]" />
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-[var(--fm-ink)] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="font-display text-base font-extrabold text-[var(--fm-ink)]">
                    {g.name}
                  </div>
                  <p className="text-xs text-[var(--fm-ink-2)] leading-snug">
                    {g.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-2 border-t border-[var(--fm-border)]">
          <div className="lg:col-span-8 space-y-3">
            <h2 className="font-display text-xl font-bold text-[var(--fm-ink)] flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--fm-coral)]" />
              2. Invite Family Members (2 or more players)
            </h2>

            {loading ? (
              <div className="h-16 rounded-[16px] bg-[var(--fm-cream-2)] animate-pulse" />
            ) : members.length === 0 ? (
              <div className="rounded-[18px] bg-[var(--fm-cream)] border border-dashed border-[var(--fm-border)] p-5 text-sm">
                Add your family members first with their registered email or phone number so you can invite them.{" "}
                <Link href="/family/new" className="font-bold text-[var(--fm-coral-deep)] underline">
                  Add Loved One
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {members.map((m) => {
                  const checked = selectedMembers.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMember(m.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border-2 text-sm font-bold cursor-pointer transition-colors ${
                        checked
                          ? "bg-[var(--fm-forest)] text-[var(--fm-cream)] border-[var(--fm-forest)]"
                          : "bg-[var(--fm-cream)] text-[var(--fm-ink)] border-[var(--fm-border)] hover:bg-[var(--fm-cream-2)]"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          checked ? "bg-white text-[var(--fm-forest)] border-white" : "border-[var(--fm-muted)]"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span>
                        {m.name} ({m.relationship})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--fm-muted)]">
              Rounds
            </label>
            <div className="flex gap-2">
              {[3, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRoundsTotal(n)}
                  className={`flex-1 py-2 rounded-[12px] border text-sm font-bold cursor-pointer ${
                    roundsTotal === n
                      ? "bg-[var(--fm-ink)] text-white border-[var(--fm-ink)]"
                      : "bg-[var(--fm-cream)] border-[var(--fm-border)]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <button
                type="submit"
                disabled={creating || selectedMembers.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--fm-coral)] hover:bg-[var(--fm-coral-hover)] text-white font-bold py-3.5 px-6 text-sm cursor-pointer disabled:opacity-50 shadow-[var(--shadow-coral)]"
              >
                <Send className="w-4 h-4" />
                {creating ? "Sending Invites..." : "Send Invites & Open Room"}
              </button>

              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateSolo()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--fm-cream)] hover:bg-[var(--fm-cream-2)] text-[var(--fm-ink)] border border-[var(--fm-border-strong)] font-bold py-2.5 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 text-[var(--fm-forest)]" />
                Play Solo (Test Mode)
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-[14px] bg-[var(--fm-peach)] border border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] px-4 py-2.5 text-xs font-bold">
            {error}
          </div>
        )}
      </form>

      {/* Active & Recent Rooms */}
      {games.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[var(--fm-ink)]">
            Your Game Rooms
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {games.map((g) => (
              <Link
                key={g.id}
                href={`/games/${g.id}`}
                className="rounded-[22px] bg-[var(--fm-paper)] border border-[var(--fm-border)] p-4 shadow-sm hover:shadow-md transition-shadow space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-base text-[var(--fm-ink)] truncate">
                    {g.title}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      g.status === "active"
                        ? "bg-[var(--fm-sage-soft)] text-[var(--fm-sage-ink)]"
                        : g.status === "waiting"
                          ? "bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)]"
                          : "bg-[var(--fm-cream-2)] text-[var(--fm-muted)]"
                    }`}
                  >
                    {g.status}
                  </span>
                </div>
                <div className="text-xs text-[var(--fm-muted)]">
                  Host: {g.host_name} • {g.players.length} players • Round {g.current_round}/{g.rounds_total}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
