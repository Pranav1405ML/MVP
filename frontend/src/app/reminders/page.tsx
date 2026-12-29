"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle,
  Clock,
  List,
  Mail,
  PhoneCall,
  Plus,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import {
  CalendarItem,
  CalendarResponse,
  FamilyEventType,
  FamilyMember,
  Reminder,
  ReminderCadence,
} from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { VoicePostcardModal } from "@/components/VoicePostcardModal";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function RemindersPage() {
  const { user, updateSettings } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedDay, setSelectedDay] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [calendarData, setCalendarData] = useState<CalendarResponse | null>(null);

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [memberId, setMemberId] = useState("");
  const [title, setTitle] = useState("");
  const [friendlyMessage, setFriendlyMessage] = useState("");
  const [scheduledDateTime, setScheduledDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [cadence, setCadence] = useState<ReminderCadence>("every_3_days");
  const [saving, setSaving] = useState(false);

  // Family Event creation state
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState<FamilyEventType>("birthday");
  const [eventMemberId, setEventMemberId] = useState("");

  // Busy-Day Voice Postcard modal
  const [postcardTarget, setPostcardTarget] = useState<{
    memberId: string;
    memberName: string;
    reminderId: string;
  } | null>(null);
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);
  const [runningCheckIns, setRunningCheckIns] = useState(false);

  const refreshData = async (targetMonth = month) => {
    const [rem, fam, cal] = await Promise.all([
      api.listReminders(),
      api.listFamily(),
      api.listCalendar(targetMonth),
    ]);
    setReminders(rem);
    setMembers(fam);
    setCalendarData(cal);
    setMemberId((prev) => prev || fam[0]?.id || "");
    setLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      api.listReminders(),
      api.listFamily(),
      api.listCalendar(month),
    ])
      .then(([rem, fam, cal]) => {
        if (cancelled) return;
        setReminders(rem);
        setMembers(fam);
        setCalendarData(cal);
        setMemberId((prev) => prev || fam[0]?.id || "");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, month, user?.show_festival_reminders]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId || !title.trim()) return;
    setSaving(true);
    try {
      const iso = new Date(scheduledDateTime).toISOString();
      await api.createReminder({
        member_id: memberId,
        title: title.trim(),
        friendly_message: friendlyMessage.trim(),
        scheduled_for: iso,
        cadence,
      });
      setTitle("");
      setFriendlyMessage("");
      await refreshData();
    } finally {
      setSaving(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    await api.createFamilyEvent({
      member_id: eventMemberId || null,
      title: eventTitle.trim(),
      event_date: selectedDay,
      event_type: eventType,
      recurring_yearly: eventType === "birthday" || eventType === "anniversary",
    });
    setEventTitle("");
    setShowEventForm(false);
    await refreshData();
  };

  const handleReschedule = async (id: string, days: number) => {
    await api.rescheduleReminder(id, { days_offset: days });
    await refreshData();
  };

  const handleDismiss = async (id: string) => {
    await api.dismissReminder(id);
    await refreshData();
  };

  const handleComplete = async (id: string) => {
    await api.completeReminder(id);
    await refreshData();
  };

  const handleDeleteReminder = async (id: string) => {
    await api.deleteReminder(id);
    await refreshData();
  };

  const handleDeleteEvent = async (eventId: string) => {
    await api.deleteFamilyEvent(eventId);
    await refreshData();
  };

  const handleEmailReminder = async (id: string) => {
    setEmailStatusMsg(null);
    const res = await api.emailReminder(id);
    setEmailStatusMsg(res.note);
  };

  const handleRunCheckIns = async () => {
    setRunningCheckIns(true);
    setEmailStatusMsg(null);
    try {
      const res = await api.runFamilyCheckIns();
      await refreshData();
      if (res.due_members.length === 0) {
        setEmailStatusMsg(
          `Checked ${res.checked_members} family member(s) — everyone is within their check-in goal!`
        );
      } else {
        const names = res.due_members.map((m) => `${m.name} (${m.days_since_contact}d)`).join(", ");
        const emailNote = res.email_result ? ` ${res.email_result.note}` : "";
        setEmailStatusMsg(`Check-in due for: ${names}.${emailNote}`);
      }
    } finally {
      setRunningCheckIns(false);
    }
  };

  // Build monthly calendar grid cells
  const [yr, mo] = month.split("-").map(Number);
  const firstDayOfWeek = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const monthLabel = new Date(Date.UTC(yr, mo - 1, 1)).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const itemsByDate: Record<string, CalendarItem[]> = {};
  for (const it of calendarData?.items || []) {
    itemsByDate[it.date] = itemsByDate[it.date] || [];
    itemsByDate[it.date].push(it);
  }
  const selectedDayItems = itemsByDate[selectedDay] || [];

  return (
    <div className="space-y-6 animate-warm-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--fm-orange-ink)]">
            <CalendarDays className="w-3.5 h-3.5 text-[var(--fm-orange)]" />
            Family Planner
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
            Calendar &amp; Reminders
          </h1>
          {!senior && (
            <p className="text-sm text-[var(--fm-muted)]">
              Birthdays, gentle check-ins, festivals, and quick voice postcards.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!senior && members.length > 0 && (
            <button
              type="button"
              disabled={runningCheckIns}
              onClick={handleRunCheckIns}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] border border-[var(--cfm-coral-border)] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              {runningCheckIns ? "Checking..." : "Check All Family & Email Due"}
            </button>
          )}
          {!senior && (
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--cfm-paper)] border border-[var(--cfm-border)] text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={user?.show_festival_reminders ?? true}
                onChange={(e) =>
                  updateSettings({ show_festival_reminders: e.target.checked })
                }
                className="w-3.5 h-3.5 accent-[var(--cfm-coral)]"
              />
              Indian Festivals
            </label>
          )}

          <div className="inline-flex rounded-[10px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-1">
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer ${
                view === "calendar"
                  ? "bg-[var(--cfm-navy)] text-white"
                  : "text-[var(--cfm-navy-muted)]"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer ${
                view === "list"
                  ? "bg-[var(--cfm-navy)] text-white"
                  : "text-[var(--cfm-navy-muted)]"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              All Reminders
            </button>
          </div>
        </div>
      </div>

      {/* Upcoming Special Occasion / Festival Nudge — Bold Coral/Sunshine Banner */}
      {calendarData?.upcoming_events && calendarData.upcoming_events.length > 0 && (
        <div className="rounded-[24px] bg-[var(--fm-sun)] border-2 border-[#E6B83E] px-6 py-4 flex flex-wrap items-center justify-between gap-3 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-3 text-sm sm:text-base font-bold text-[var(--fm-ink)]">
            <div className="w-10 h-10 rounded-[14px] bg-[#FFF8ED] text-[var(--fm-coral-deep)] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <span>
              Coming up: <strong className="font-display text-lg">{calendarData.upcoming_events[0].title}</strong> (
              {calendarData.upcoming_events[0].date}) — {calendarData.upcoming_events[0].subtitle}
            </span>
          </div>
        </div>
      )}

      {/* Calendar View */}
      {view === "calendar" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 rounded-[30px] bg-[var(--fm-cream-2)] border-2 border-[var(--fm-border)] p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-2 rounded-[10px] border border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h2 className="font-display text-xl font-bold">{monthLabel}</h2>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-2 rounded-[10px] border border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)] cursor-pointer rotate-180"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--cfm-navy-muted)] uppercase">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                <div key={`pad-${idx}`} className="h-16 sm:h-20 rounded-[10px] bg-[var(--cfm-cream)]/40" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dateStr = `${month}-${String(dayNum).padStart(2, "0")}`;
                const dayItems = itemsByDate[dateStr] || [];
                const isSelected = selectedDay === dateStr;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDay(dateStr)}
                    className={`h-16 sm:h-20 rounded-[10px] border p-1.5 text-left flex flex-col justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? "border-[var(--cfm-coral)] bg-[var(--cfm-coral-soft)]/50 ring-1 ring-[var(--cfm-coral)]"
                        : "border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-cream)]"
                    }`}
                  >
                    <span className="text-xs font-bold">{dayNum}</span>
                    <div className="flex flex-wrap gap-1">
                      {dayItems.slice(0, 4).map((it) => (
                        <span
                          key={it.id}
                          title={it.title}
                          className={`w-2.5 h-2.5 rounded-full ${
                            it.kind === "completed_call"
                              ? "bg-[var(--fm-leaf)]"
                              : it.kind === "reminder"
                              ? "bg-[var(--fm-coral)]"
                              : it.kind === "festival"
                              ? "bg-[var(--fm-sun)]"
                              : "bg-[var(--fm-lavender)]"
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-4 text-[11px] font-bold text-[var(--fm-muted)] pt-2 border-t border-[var(--fm-border)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--fm-coral)]" /> Scheduled Call
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--fm-leaf)]" /> Completed Call
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--fm-lavender)]" /> Birthday / Event
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--fm-sun)]" /> Festival
              </span>
            </div>
          </section>

          {/* Selected Day Agenda — Bold Deep Forest Surface */}
          <aside className="lg:col-span-4 rounded-[30px] bg-[var(--fm-forest)] text-[#FFF8ED] p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-extrabold text-[#FFF8ED]">{selectedDay}</h3>
              {!senior && (
                <button
                  type="button"
                  onClick={() => setShowEventForm((s) => !s)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[var(--fm-sun)] text-[var(--fm-sun-ink)] text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Date
                </button>
              )}
            </div>

            {showEventForm && (
              <form
                onSubmit={handleCreateEvent}
                className="rounded-[18px] bg-[#FFF8ED] text-[#2B221D] p-3.5 space-y-2.5"
              >
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g., Mom's Birthday"
                  className="w-full rounded-[8px] border border-[var(--cfm-border)] bg-white px-3 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as FamilyEventType)}
                    className="rounded-[8px] border border-[var(--cfm-border)] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="birthday">Birthday</option>
                    <option value="anniversary">Anniversary</option>
                    <option value="checkup">Doctor Checkup</option>
                    <option value="custom">Custom</option>
                  </select>
                  <select
                    value={eventMemberId}
                    onChange={(e) => setEventMemberId(e.target.value)}
                    className="rounded-[8px] border border-[var(--cfm-border)] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Family-wide</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded-[8px] bg-[var(--cfm-coral)] text-white text-xs font-bold cursor-pointer"
                >
                  Save Event
                </button>
              </form>
            )}

            {selectedDayItems.length === 0 ? (
              <div className="rounded-[18px] bg-[#FFF8ED]/12 border border-[#FFF8ED]/20 p-5 text-xs font-medium text-[#FFF8ED]/85">
                Nothing scheduled for this day yet. Add a birthday or plan a quick hello!
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayItems.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-[18px] bg-[#FFF8ED] text-[#2B221D] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-[var(--cfm-coral)]">
                        {it.kind.replace("_", " ")}
                      </span>
                      {it.kind === "event" && (
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(it.id)}
                          className="text-[var(--cfm-coral-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="font-bold text-sm">{it.title}</div>
                    {it.subtitle && (
                      <p className="text-xs text-[var(--cfm-navy-muted)]">{it.subtitle}</p>
                    )}
                    {it.member_id && it.kind !== "completed_call" && (
                      <Link
                        href={`/call/${it.member_id}`}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-[8px] bg-[var(--cfm-coral)] text-white text-xs font-bold mt-1"
                      >
                        <PhoneCall className="w-3 h-3" />
                        Call
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Schedule New Reminder Form */}
      {!senior && members.length > 0 && (
        <form
          onSubmit={handleCreateReminder}
          className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4"
        >
          <div className="font-display text-lg font-bold">Schedule Call Reminder</div>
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
              <option value="daily">Daily (auto-resets)</option>
              <option value="every_3_days">Every 3 days (auto-resets)</option>
              <option value="weekly">Weekly (auto-resets)</option>
              <option value="biweekly">Every 2 weeks (auto-resets)</option>
              <option value="monthly">Monthly (auto-resets)</option>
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

      {emailStatusMsg && (
        <div className="rounded-[12px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] px-4 py-2.5 text-xs font-semibold">
          {emailStatusMsg}
        </div>
      )}

      {/* Reminders List (Always shown in List view, and upcoming shown below Calendar too) */}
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
      ) : reminders.length > 0 && (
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
                  <span className="px-2 py-0.5 rounded-full bg-[var(--cfm-marigold-soft)] text-[var(--cfm-marigold-ink)] uppercase font-bold">
                    {rem.status}
                  </span>
                  <span>{rem.cadence.replace(/_/g, " ")}</span>
                  {rem.cadence !== "once" && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)] text-[11px]">
                      Auto-resets after call
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatFriendlyDate(rem.scheduled_for)}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold">
                  {rem.title} — {rem.member_name}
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
                {!senior && (
                  <button
                    type="button"
                    onClick={() =>
                      setPostcardTarget({
                        memberId: rem.member_id,
                        memberName: rem.member_name || "Family",
                        reminderId: rem.id,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-[var(--cfm-marigold-soft)] text-[var(--cfm-marigold-ink)] text-xs font-bold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    10s Postcard
                  </button>
                )}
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
                    onClick={() => handleEmailReminder(rem.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-semibold cursor-pointer"
                    title="Send this reminder to your email"
                  >
                    <Mail className="w-3.5 h-3.5 text-[var(--cfm-coral)]" />
                    Email
                  </button>
                )}
                {!senior && (
                  <button
                    type="button"
                    onClick={() => handleDeleteReminder(rem.id)}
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

      {postcardTarget && (
        <VoicePostcardModal
          memberId={postcardTarget.memberId}
          memberName={postcardTarget.memberName}
          reminderId={postcardTarget.reminderId}
          onClose={() => setPostcardTarget(null)}
          onSent={() => refreshData()}
        />
      )}
    </div>
  );
}
