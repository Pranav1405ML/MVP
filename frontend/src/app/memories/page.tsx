"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookHeart, Heart, PlusCircle, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { FamilyMember, MemoryEntry } from "@/lib/types";
import { useApp } from "@/components/AppContext";

export default function MemoriesPage() {
  const { user } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [filterMember, setFilterMember] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState("warm");
  const [callerConsent, setCallerConsent] = useState(false);
  const [calleeConsent, setCalleeConsent] = useState(false);
  const [genSummary, setGenSummary] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      api.listMemories(filterMember || undefined),
      api.listFamily(),
    ])
      .then(([mems, fam]) => {
        if (cancelled) return;
        setMemories(mems);
        setMembers(fam);
        setMemberId((prev) => prev || fam[0]?.id || "");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filterMember, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callerConsent || !calleeConsent) {
      setFormError("Both participants must consent.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await api.createMemory({
        member_id: memberId,
        title: title.trim(),
        notes: notes.trim(),
        mood,
        tags: [],
        caller_consent: callerConsent,
        callee_consent: calleeConsent,
        generate_ai_summary: genSummary,
      });
      setMemories((prev) => [created, ...prev]);
      setShowAdd(false);
      setTitle("");
      setNotes("");
      setCallerConsent(false);
      setCalleeConsent(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold">Memory Journal</h1>

        <div className="flex items-center gap-2">
          {members.length > 0 && (
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="rounded-xl border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm font-semibold"
            >
              <option value="">All Members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}

          {!senior && members.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAdd((s) => !s)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              Add Note
            </button>
          )}
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4"
        >
          {formError && (
            <div className="rounded-xl bg-[#FDE8E2] text-[#8F2815] px-4 py-2 text-xs font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="rounded-xl border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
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
              placeholder="Title *"
              className="rounded-xl border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            />

            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="rounded-xl border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            >
              <option value="warm">Warm</option>
              <option value="joyful">Joyful</option>
              <option value="grateful">Grateful</option>
              <option value="nostalgic">Nostalgic</option>
            </select>
          </div>

          <textarea
            rows={2}
            required
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write memory note..."
            className="w-full rounded-xl border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
          />

          <div className="rounded-2xl bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2">
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={callerConsent}
                onChange={(e) => setCallerConsent(e.target.checked)}
                className="w-4 h-4 accent-[var(--cfm-coral)]"
              />
              {user?.name || "You"} consent
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={calleeConsent}
                onChange={(e) => setCalleeConsent(e.target.checked)}
                className="w-4 h-4 accent-[var(--cfm-coral)]"
              />
              Family member consents
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--cfm-navy-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={genSummary}
                onChange={(e) => setGenSummary(e.target.checked)}
                className="w-4 h-4 accent-[var(--cfm-sage)]"
              />
              Generate short summary
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-xl border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !callerConsent || !calleeConsent}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Heart className="w-4 h-4" />
              Save
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      ) : members.length === 0 ? (
        <div className="rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-3">
          <BookHeart className="w-9 h-9 mx-auto text-[var(--cfm-coral)]" />
          <p className="font-semibold">Add a family member to start saving shared memories.</p>
          <Link
            href="/family/new"
            className="inline-block px-5 py-2.5 rounded-xl bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Add Family Member
          </Link>
        </div>
      ) : memories.length === 0 ? (
        <div className="rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-2">
          <BookHeart className="w-9 h-9 mx-auto text-[var(--cfm-coral)]" />
          <p className="font-semibold">No memories saved yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {memories.map((entry) => (
            <article
              key={entry.id}
              className="rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cfm-navy-muted)]">
                    <span className="text-[var(--cfm-coral)] font-bold">{entry.member_name}</span>
                    <span>•</span>
                    <span>{formatFriendlyDate(entry.created_at)}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold">{entry.title}</h2>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-sage-soft)] text-[#1D5E4C]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Consented
                  </span>
                  {!senior && (
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      className="p-2 rounded-xl text-[#9A2E1A] hover:bg-[#FDE8E2] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {entry.ai_summary && (
                <p className="rounded-2xl bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 text-sm font-medium">
                  {entry.ai_summary}
                </p>
              )}

              <p className="text-sm text-[var(--cfm-navy-muted)] whitespace-pre-line">
                {entry.notes}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
