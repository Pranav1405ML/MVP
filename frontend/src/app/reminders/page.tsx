"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle,
  Clock,
  PhoneCall,
  Trash2,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { FamilyMember, Reminder, ReminderCadence } from "@/lib/types";
import { useApp } from "@/components/AppContext";

function RemindersInner() {
  const { user } = useApp();
  const senior = Boolean(user?.senior_mode);
  const searchParams = useSearchParams();
  const preselectedMember = searchParams.get("member") || "";

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [memberId, setMemberId] = useState(preselectedMember);
  const [title, setTitle] = useState("");
  const [friendlyMessage, setFriendlyMessage] = useState("");
  const [scheduledDateTime, setScheduledDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [cadence, setCadence] = useState<ReminderCadence>("every_3_days");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([api.listReminders(), api.listFamily()])
      .then(([rem, fam]) => {
        if (cancelled) return;
        setReminders(rem);
        setMembers(fam);
        setMemberId((prev) => prev || preselectedMember || fam[0]?.id || "");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [preselectedMember, user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId || !title.trim()) return;
    setSaving(true);
    try {
      const iso = new Date(scheduledDateTime).toISOString();
      const created = await api.createReminder({
        member_id: memberId,
        title: title.trim(),
        friendly_message: friendlyMessage.trim(),
        scheduled_for: iso,
        cadence,
      });
      setReminders((prev) => [created, ...prev]);
      setTitle("");
      setFriendlyMessage("");
    } finally {
      setSaving(false);
    }
  };

  const handleReschedule = async (id: string, days: number) => {
    const updated = await api.rescheduleReminder(id, { days_offset: days });
    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const handleDismiss = async (id: string) => {
    const updated = await api.dismissReminder(id);
    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const handleComplete = async (id: string) => {
    const updated = await api.completeReminder(id);
    setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const handleDelete = async (id: string) => {
    await api.deleteReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">Reminders</h1>

      {!senior && members.length > 0 && (
        <form
          onSubmit={handleCreate}
          className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Reminder title *"
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            />

            <input
              type="datetime-local"
              value={scheduledDateTime}
              onChange={(e) => setScheduledDateTime(e.target.value)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            />

            <select
              value={cadence}
              onChange={(e) => setCadence(e.target.value as ReminderCadence)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="once">One-time</option>
              <option value="daily">Daily</option>
              <option value="every_3_days">Every 3 days</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Every 2 weeks</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={friendlyMessage}
              onChange={(e) => setFriendlyMessage(e.target.value)}
              placeholder="Optional note"
              className="flex-1 rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Add Reminder"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-36 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      ) : members.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-3">
          <p className="font-semibold">Add a family member first to schedule reminders.</p>
          <Link
            href="/family/new"
            className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Add Family Member
          </Link>
        </div>
      ) : reminders.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center text-sm text-[var(--cfm-navy-muted)]">
          No reminders scheduled yet.
        </div>
      ) : (
        <div className="space-y-3">
          {reminders.map((rem) => (
            <article
              key={rem.id}
              className={`rounded-[14px] bg-[var(--cfm-paper)] border p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                rem.status === "dismissed"
                  ? "opacity-60 border-[var(--cfm-border)]"
                  : "border-[var(--cfm-border)]"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--cfm-navy-muted)]">
                  <span className="px-2 py-0.5 rounded-full bg-[var(--cfm-marigold-soft)] text-[var(--cfm-marigold-ink)] font-bold">
                    {rem.status}
                  </span>
                  <span>{rem.cadence.replace(/_/g, " ")}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatFriendlyDate(rem.scheduled_for)}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold">
                  {rem.title} ({rem.member_name})
                </h2>
                {rem.friendly_message && (
                  <p className="text-sm text-[var(--cfm-navy-muted)]">{rem.friendly_message}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/call/${rem.member_id}`}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--cfm-coral)] text-white font-bold px-4 py-2 text-xs"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call
                </Link>
                <button
                  type="button"
                  onClick={() => handleComplete(rem.id)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] text-xs font-bold cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => handleReschedule(rem.id, 2)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-bold cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  +2d
                </button>
                {rem.status === "upcoming" && (
                  <button
                    type="button"
                    onClick={() => handleDismiss(rem.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Dismiss
                  </button>
                )}
                {!senior && (
                  <button
                    type="button"
                    onClick={() => handleDelete(rem.id)}
                    className="p-2 rounded-[10px] text-[var(--cfm-coral-danger)] hover:bg-[var(--cfm-coral-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RemindersPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      }
    >
      <RemindersInner />
    </Suspense>
  );
}
