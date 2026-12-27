"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Clock, Mail, PhoneCall, Send, UserPlus, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { playBase64AudioOrBrowser } from "@/lib/speech";
import { FamilyMember, Reminder, VoicePostcard } from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { FamilyCard } from "@/components/FamilyCard";
import { VoicePostcardModal } from "@/components/VoicePostcardModal";

export default function DashboardPage() {
  const { user } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [postcards, setPostcards] = useState<VoicePostcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPostcardModal, setShowPostcardModal] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    // Fetch reminders first (auto-syncs overdue check-ins across all family members)
    api
      .listReminders()
      .then((rem) =>
        Promise.all([api.listFamily(), api.listPostcards()]).then(
          ([fam, pcd]) => ({ fam, rem, pcd })
        )
      )
      .then(({ fam, rem, pcd }) => {
        if (cancelled) return;
        setMembers(fam);
        setReminders(rem.filter((r) => r.status === "upcoming"));
        setPostcards(
          pcd.filter((p) => p.recipient_user_id === user.id && !p.is_read)
        );
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load dashboard.");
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">
            Hi, {user?.name || "there"}
          </h1>
          {user?.city && (
            <p className="text-sm text-[var(--cfm-navy-muted)]">{user.city}</p>
          )}
        </div>

        <Link
          href="/family/new"
          className={`inline-flex items-center gap-2 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold shadow-xs ${
            senior ? "px-6 py-4 text-lg" : "px-4 py-2.5 text-sm"
          }`}
        >
          <UserPlus className="w-4 h-4" />
          Add Family Member
        </Link>
      </div>

      {/* Unread Received Voice Postcards */}
      {postcards.map((card) => (
        <section
          key={card.id}
          className="rounded-[12px] bg-[var(--cfm-sage-soft)] border border-[var(--cfm-sage-border)] px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <Mail className="w-5 h-5 text-[var(--cfm-sage)] shrink-0" />
            <div>
              <div className="font-bold text-sm text-[var(--cfm-sage-ink)]">
                Voice Postcard from {card.sender_name}
              </div>
              <p className="text-sm text-[var(--cfm-navy)]">{card.translated_text}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handlePlayPostcard(card)}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--cfm-sage)] text-white font-bold px-4 py-2 text-xs cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            Play
          </button>
        </section>
      ))}

      {/* Compact Reminder Bar + Busy-Day Rescue */}
      {topReminder && (
        <section className="rounded-[12px] bg-[var(--cfm-marigold-soft)] border border-[var(--cfm-marigold-border-soft)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-[var(--cfm-coral)] shrink-0" />
            <div>
              <div className="font-bold text-sm sm:text-base">{topReminder.friendly_message}</div>
              <div className="inline-flex items-center gap-1 text-xs text-[var(--cfm-marigold-ink)]">
                <Clock className="w-3 h-3" />
                {formatFriendlyDate(topReminder.scheduled_for)}
                {reminders.length > 1 && (
                  <Link href="/reminders" className="ml-2 underline font-bold">
                    +{reminders.length - 1} more due
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/call/${topReminder.member_id}`}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--cfm-coral)] text-white font-bold px-3.5 py-2 text-xs"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Call
            </Link>
            {!senior && (
              <button
                type="button"
                onClick={() => setShowPostcardModal(true)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-white border border-[var(--cfm-marigold-border-soft)] text-[var(--cfm-marigold-ink)] font-bold px-3 py-2 text-xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                10s Postcard
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDismissReminder(topReminder.id)}
              className="px-3 py-2 rounded-[10px] bg-white/80 text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      {/* Family Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-[12px] bg-[var(--cfm-coral-soft)] border border-[var(--cfm-coral-border)] p-4 text-sm text-[var(--cfm-coral-ink)]">
          {error}
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-4">
          <h2 className="font-display text-2xl font-bold">No family members yet</h2>
          <p className="text-sm text-[var(--cfm-navy-muted)]">
            Add your first family member to start calling across languages.
          </p>
          <Link
            href="/family/new"
            className="inline-flex items-center gap-2 rounded-[12px] bg-[var(--cfm-coral)] text-white font-bold px-5 py-3 text-sm"
          >
            <UserPlus className="w-4 h-4" />
            Add Family Member
          </Link>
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
