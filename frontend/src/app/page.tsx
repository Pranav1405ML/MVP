"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookHeart,
  CalendarDays,
  Clock,
  Heart,
  Mail,
  PhoneCall,
  Send,
  Sparkles,
  UserPlus,
  Volume2,
} from "lucide-react";
import { api, resolveMediaUrl } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { playBase64AudioOrBrowser } from "@/lib/speech";
import {
  CalendarItem,
  FamilyMember,
  MemoryEntry,
  Reminder,
  VoicePostcard,
} from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { FamilyCard } from "@/components/FamilyCard";
import { VoicePostcardModal } from "@/components/VoicePostcardModal";

function getWarmGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const { user } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [postcards, setPostcards] = useState<VoicePostcard[]>([]);
  const [recentMemories, setRecentMemories] = useState<MemoryEntry[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPostcardModal, setShowPostcardModal] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const currentMonth = new Date().toISOString().slice(0, 7);

    // Fetch reminders first (auto-syncs overdue check-ins across all family members)
    api
      .listReminders()
      .then((rem) =>
        Promise.all([
          api.listFamily(),
          api.listPostcards(),
          api.listMemories().catch(() => [] as MemoryEntry[]),
          api.listCalendar(currentMonth).catch(() => null),
        ]).then(([fam, pcd, mems, cal]) => ({ fam, rem, pcd, mems, cal }))
      )
      .then(({ fam, rem, pcd, mems, cal }) => {
        if (cancelled) return;
        setMembers(fam);
        setReminders(rem.filter((r) => r.status === "upcoming"));
        setPostcards(
          pcd.filter((p) => p.recipient_user_id === user.id && !p.is_read)
        );
        setRecentMemories(mems.slice(0, 3));
        setUpcomingEvents((cal?.upcoming_events || []).slice(0, 5));
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Could not load your home right now."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleDismissReminder = async (id: string) => {
    await api.dismissReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handlePlayPostcard = async (card: VoicePostcard) => {
    await playBase64AudioOrBrowser({
      audioBase64: card.audio_base64,
      mimeType: card.audio_mime_type,
      text: card.translated_text,
      language: card.target_language,
      useBrowserFallback: card.use_browser_speech_fallback,
    });
    await api.markPostcardRead(card.id);
    setPostcards((prev) => prev.filter((p) => p.id !== card.id));
  };

  const topReminder = reminders[0];
  const dueMember = members.find((m) => m.checkin_due) || members[0];
  const firstName = (user?.name || "there").split(" ")[0];

  return (
    <div className="space-y-8 animate-warm-fade-up">
      {/* A. SHOWSTOPPER CORAL WELCOME HERO */}
      <section className="relative overflow-hidden rounded-[36px] bg-[var(--fm-coral)] text-[#FFFBF4] shadow-[var(--shadow-lift)]">
        {/* Subtle decorative colour discs */}
        <div className="pointer-events-none absolute -top-16 -right-12 w-64 h-64 rounded-full bg-[var(--fm-sun)]/25" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 w-72 h-72 rounded-full bg-[var(--fm-pink)]/22" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-6 items-center p-6 sm:p-9 lg:p-11">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--fm-sun)] text-[var(--fm-sun-ink)] text-xs font-extrabold">
                <Heart className="w-3.5 h-3.5 fill-[var(--fm-sun-ink)]" />
                {getWarmGreeting()}, {firstName}
              </span>
              {user?.city && (
                <span className="px-3.5 py-1.5 rounded-full bg-[#FFF8ED]/22 text-[#FFFBF4] text-xs font-bold backdrop-blur-xs">
                  {user.city}
                </span>
              )}
            </div>

            <h1
              className={`font-display font-extrabold leading-[1.04] tracking-tight text-[#FFFBF4] ${
                senior
                  ? "text-4xl sm:text-5xl"
                  : "text-4xl sm:text-5xl lg:text-[54px]"
              }`}
            >
              Your people, your happy place.
            </h1>

            <p
              className={`text-[#FFFBF4]/92 max-w-xl font-medium ${
                senior ? "text-xl" : "text-base sm:text-lg"
              }`}
            >
              {members.length > 0
                ? "Distance feels smaller when you say hello. Call your loved ones in their own language or save a little moment together."
                : "Your family story starts here. Welcome your first loved one inside and stay close from anywhere."}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {dueMember ? (
                <Link
                  href={`/call/${dueMember.id}`}
                  className={`inline-flex items-center gap-2 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[#FFF8ED] font-bold shadow-[var(--shadow-forest)] ${
                    senior ? "px-8 py-4 text-xl" : "px-7 py-3.5 text-sm sm:text-base"
                  }`}
                >
                  <PhoneCall className="w-5 h-5" />
                  Call {dueMember.name.split(" ")[0]} Now
                </Link>
              ) : (
                <Link
                  href="/family/new"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[#FFF8ED] font-bold px-7 py-3.5 text-sm sm:text-base shadow-[var(--shadow-forest)]"
                >
                  <UserPlus className="w-5 h-5" />
                  Add Your First Loved One
                </Link>
              )}

              {!senior && (
                <Link
                  href="/memories"
                  className="inline-flex items-center gap-2 rounded-full bg-[#FFF8ED] hover:bg-[var(--fm-sun)] text-[var(--fm-ink)] font-bold px-6 py-3.5 text-sm sm:text-base"
                >
                  <BookHeart className="w-4 h-4 text-[var(--fm-coral-deep)]" />
                  Open Scrapbook
                </Link>
              )}
            </div>
          </div>

          {/* Layered editorial artwork */}
          {!senior && (
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[380px]">
                <div className="absolute -inset-2 rounded-[32px] bg-[var(--fm-sun)]/80 rotate-[-3deg]" />
                <div className="relative rounded-[28px] overflow-hidden border-4 border-[#FFF8ED] shadow-[var(--shadow-lift)] rotate-[1.5deg] bg-[var(--fm-peach)]">
                  <img
                    src="/images/hero-family.jpg"
                    alt="Multigenerational family connected warmly across sunlit homes"
                    className="w-full h-[240px] sm:h-[268px] object-cover"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Unread Received Voice Postcards — bold sage green band */}
      {postcards.map((card) => (
        <section
          key={card.id}
          className="rounded-[28px] bg-[var(--fm-sage)] border-2 border-[#9EBF85] px-6 py-5 flex flex-wrap items-center justify-between gap-4 shadow-[var(--shadow-soft)]"
        >
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-[18px] bg-[var(--fm-forest)] text-[#FFF8ED] flex items-center justify-center shrink-0">
              <Mail className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[var(--fm-forest)]">
                Voice Postcard from {card.sender_name}
              </span>
              <p className="font-display text-lg sm:text-xl font-bold text-[#1E3226] mt-0.5">
                &ldquo;{card.translated_text}&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handlePlayPostcard(card)}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[#FFF8ED] font-bold px-6 py-3 text-sm cursor-pointer shrink-0 shadow-[var(--shadow-forest)]"
          >
            <Volume2 className="w-4 h-4" />
            Listen Now
          </button>
        </section>
      ))}

      {/* Gentle Check-In Suggestion — bold sunshine yellow band */}
      {topReminder && (
        <section className="rounded-[28px] bg-[var(--fm-sun)] border-2 border-[#E9BD44] px-6 py-5 flex flex-wrap items-center justify-between gap-4 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-[18px] bg-[#FFF8ED] text-[var(--fm-coral-deep)] flex items-center justify-center shrink-0 shadow-xs">
              <Bell className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--fm-sun-ink)]">
                Gentle nudge
              </span>
              <div className="font-display font-extrabold text-lg sm:text-xl text-[var(--fm-ink)] leading-snug">
                {topReminder.friendly_message}
              </div>
              <div className="inline-flex items-center flex-wrap gap-1.5 text-xs font-bold text-[var(--fm-sun-ink)] mt-0.5">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatFriendlyDate(topReminder.scheduled_for)}</span>
                {reminders.length > 1 && (
                  <Link href="/reminders" className="ml-1 underline font-extrabold">
                    +{reminders.length - 1} more planned
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/call/${topReminder.member_id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[#FFF8ED] font-bold px-5 py-2.5 text-sm shadow-[var(--shadow-forest)]"
            >
              <PhoneCall className="w-4 h-4" />
              Say Hello
            </Link>
            {!senior && (
              <button
                type="button"
                onClick={() => setShowPostcardModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8ED] hover:bg-white text-[var(--fm-ink)] font-bold px-4 py-2.5 text-sm cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                10s Postcard
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDismissReminder(topReminder.id)}
              className="px-4 py-2.5 rounded-full bg-[#5A3B00]/12 hover:bg-[#5A3B00]/20 text-xs font-extrabold text-[var(--fm-sun-ink)] cursor-pointer"
            >
              Later
            </button>
          </div>
        </section>
      )}

      {/* B. FAMILY CIRCLE — distinct coloured cards */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--fm-coral-deep)]">
              People who matter most
            </span>
            <h2
              className={`font-display font-extrabold text-[var(--fm-ink)] ${
                senior ? "text-3xl sm:text-4xl" : "text-3xl"
              }`}
            >
              Your Family Circle
            </h2>
          </div>

          {!senior && members.length > 0 && (
            <Link
              href="/family/new"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-peach)] hover:bg-[var(--fm-peach-deep)] text-[var(--fm-coral-ink)] font-bold px-4 py-2 text-sm"
            >
              <UserPlus className="w-4 h-4" />
              Welcome someone
            </Link>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 rounded-[28px] bg-[var(--fm-peach)]/55 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-[24px] bg-[var(--fm-peach)] border-2 border-[var(--fm-coral)] p-5 text-sm font-bold text-[var(--fm-coral-ink)]">
            {error}
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-[32px] bg-[var(--fm-peach)] border-2 border-[#F3BCA0] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-center shadow-[var(--shadow-card)]">
            <div className="md:col-span-5 h-60 md:h-full">
              <img
                src="/images/empty-family.jpg"
                alt="Sunlit welcoming home archway"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="md:col-span-7 p-8 sm:p-10 space-y-4">
              <h3 className="font-display text-3xl font-extrabold text-[var(--fm-ink)]">
                Your family story starts here.
              </h3>
              <p className="text-sm sm:text-base font-medium text-[var(--fm-ink-2)] max-w-md">
                Every little check-in means a lot. Add parents, grandparents, siblings, or friends to start talking across languages.
              </p>
              <Link
                href="/family/new"
                className="inline-flex items-center gap-2 rounded-full home-btn-forest font-bold px-7 py-3.5 text-sm sm:text-base"
              >
                <UserPlus className="w-4 h-4" />
                Add Your First Loved One
              </Link>
            </div>
          </div>
        ) : (
          <div
            className={`grid gap-5 ${
              senior
                ? "grid-cols-1 md:grid-cols-2"
                : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {members.map((member) => (
              <FamilyCard key={member.id} member={member} seniorMode={senior} />
            ))}
          </div>
        )}
      </section>

      {/* C & D. ASYMMETRIC EDITORIAL LOWER SHOWCASE (Lavender Scrapbook + Forest Planner) */}
      {!senior && !loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Recent Memories — warm lavender surface */}
          <section className="lg:col-span-7 rounded-[32px] bg-[var(--fm-lavender)] border-2 border-[#C4B4EB] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--fm-lavender-ink)]">
                  From your album
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fm-ink)]">
                  Recent Memories
                </h2>
              </div>
              <Link
                href="/memories"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8ED] hover:bg-white text-[var(--fm-lavender-ink)] font-bold px-4 py-2 text-xs"
              >
                Open Scrapbook
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recentMemories.length === 0 ? (
              <div className="rounded-[24px] overflow-hidden bg-[#FFF8ED] grid grid-cols-1 sm:grid-cols-12 items-center">
                <div className="sm:col-span-5 h-44 sm:h-full">
                  <img
                    src="/images/empty-memories.jpg"
                    alt="Open family scrapbook waiting for memories"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-6 space-y-2.5">
                  <p className="font-display font-extrabold text-xl text-[var(--fm-ink)] leading-snug">
                    No memories yet. Save your first little moment!
                  </p>
                  <p className="text-xs font-medium text-[var(--fm-muted)]">
                    Keep favorite recipes, voice blessings, and family photos together forever.
                  </p>
                  <Link
                    href="/memories"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--fm-lavender-deep)] text-[#FFFBF4] text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Save a Memory
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {recentMemories.map((mem, idx) => {
                  const thumb = mem.media?.find((m) => m.media_type === "image");
                  const isFeatured = idx === 0 && recentMemories.length >= 2;
                  return (
                    <Link
                      key={mem.id}
                      href="/memories"
                      className={`group rounded-[22px] bg-[#FFF8ED] p-2.5 pb-4 shadow-[var(--shadow-soft)] transition-all duration-300 flex flex-col ${
                        isFeatured
                          ? "sm:col-span-7 scrapbook-tilt-left"
                          : idx === 1
                          ? "sm:col-span-5 scrapbook-tilt-right"
                          : "sm:col-span-12"
                      }`}
                    >
                      <div
                        className={`rounded-[16px] overflow-hidden bg-[var(--fm-pink)]/60 ${
                          isFeatured ? "h-44" : "h-32"
                        }`}
                      >
                        {thumb ? (
                          <img
                            src={resolveMediaUrl(thumb.url)}
                            alt={mem.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[var(--fm-peach)] via-[var(--fm-sun-soft)] to-[var(--fm-pink)] flex items-center justify-center p-4">
                            <BookHeart className="w-8 h-8 text-[var(--fm-coral-deep)]/75" />
                          </div>
                        )}
                      </div>
                      <div className="px-2 pt-3 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--fm-coral-deep)]">
                          {mem.member_name} • {formatFriendlyDate(mem.created_at)}
                        </div>
                        <div className="font-display font-extrabold text-lg text-[var(--fm-ink)] leading-snug line-clamp-2">
                          {mem.title}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Moments — deep forest green surface */}
          <section className="lg:col-span-5 rounded-[32px] bg-[var(--fm-forest)] text-[#FFF8ED] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[var(--shadow-card)]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--fm-sun)]">
                    Celebrations &amp; rhythms
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#FFF8ED]">
                    Upcoming Moments
                  </h2>
                </div>
                <CalendarDays className="w-6 h-6 text-[var(--fm-sun)] shrink-0" />
              </div>

              {upcomingEvents.length === 0 ? (
                <div className="rounded-[22px] bg-[#FFF8ED]/12 border border-[#FFF8ED]/20 p-6 space-y-2">
                  <p className="font-display font-bold text-lg text-[#FFF8ED]">
                    A calm stretch ahead
                  </p>
                  <p className="text-xs text-[#FFF8ED]/80">
                    Add birthdays, anniversaries, or gentle call plans so special days never slip by.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {upcomingEvents.map((ev, idx) => (
                    <div
                      key={ev.id}
                      className={`rounded-[18px] px-4 py-3 flex items-center justify-between gap-3 ${
                        idx === 0
                          ? "bg-[var(--fm-sun)] text-[var(--fm-ink)]"
                          : idx === 1
                          ? "bg-[var(--fm-pink)] text-[var(--fm-ink)]"
                          : "bg-[#FFF8ED]/14 text-[#FFF8ED]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-display font-extrabold text-base truncate">
                          {ev.title}
                        </div>
                        <div className="text-[11px] font-bold opacity-80 truncate">
                          {ev.subtitle || ev.kind.replace("_", " ")}
                        </div>
                      </div>
                      <span className="font-mono-label text-xs font-bold shrink-0 opacity-90">
                        {ev.date.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Link
              href="/reminders"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FFF8ED] hover:bg-[var(--fm-sun)] text-[var(--fm-forest)] font-bold px-5 py-3 text-sm"
            >
              Open Family Planner
              <ArrowRight className="w-4 h-4" />
            </Link>
          </section>
        </div>
      )}

      {showPostcardModal && topReminder && (
        <VoicePostcardModal
          memberId={topReminder.member_id}
          memberName={topReminder.member_name || "Family"}
          reminderId={topReminder.id}
          onClose={() => setShowPostcardModal(false)}
          onSent={() => {
            api.listReminders().then((rem) =>
              setReminders(rem.filter((r) => r.status === "upcoming"))
            );
          }}
        />
      )}
    </div>
  );
}
