"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { LANGUAGES } from "@/lib/languages";
import { FamilyMember, FamilyMemberInput, LanguageCode } from "@/lib/types";
import { AVATAR_OPTIONS, FamilyAvatar } from "./FamilyAvatar";

export function FamilyForm({
  initial,
  mode,
}: {
  initial?: FamilyMember;
  mode: "create" | "edit";
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [relationship, setRelationship] = useState(initial?.relationship ?? "Mother");
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    initial?.preferred_language ?? "hi-IN"
  );
  const [location, setLocation] = useState(initial?.location ?? "");
  const [avatarStyle, setAvatarStyle] = useState(initial?.avatar_style ?? "warm-mom");
  const [interestsText, setInterestsText] = useState(
    initial?.interests.join(", ") ?? ""
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [checkInDays, setCheckInDays] = useState(
    initial?.check_in_frequency_days ?? 3
  );
  const [phoneHint, setPhoneHint] = useState(initial?.phone_hint ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !relationship.trim()) {
      setError("Name and relationship are required.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload: FamilyMemberInput = {
      name: name.trim(),
      relationship: relationship.trim(),
      preferred_language: preferredLanguage,
      location: location.trim(),
      avatar_style: avatarStyle,
      interests: interestsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      notes: notes.trim(),
      check_in_frequency_days: Number(checkInDays) || 3,
      phone_hint: phoneHint.trim(),
      email: email.trim(),
    };
    try {
      if (mode === "create") {
        await api.createFamilyMember(payload);
      } else if (initial) {
        await api.updateFamilyMember(initial.id, payload);
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initial) return;
    setDeleting(true);
    try {
      await api.deleteFamilyMember(initial.id);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--cfm-navy-muted)] hover:text-[var(--cfm-navy)] mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </Link>

      <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-4 mb-6">
          <FamilyAvatar style={avatarStyle} size={64} />
          <h1 className="font-display text-2xl font-bold">
            {mode === "create" ? "Add Family Member" : `Edit ${initial?.name}`}
          </h1>
        </div>

        {error && (
          <div className="mb-4 rounded-[12px] bg-[var(--cfm-coral-soft)] border border-[var(--cfm-coral-border)] text-[var(--cfm-coral-ink)] px-4 py-3 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-name">
                Name *
              </label>
              <input
                id="member-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-rel">
                Relationship *
              </label>
              <input
                id="member-rel"
                type="text"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-lang">
                Preferred Language
              </label>
              <select
                id="member-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-loc">
                City
              </label>
              <input
                id="member-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold mb-2">Avatar</span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarStyle(opt.id)}
                  className={`flex flex-col items-center gap-1 p-2 rounded-[12px] border cursor-pointer ${
                    avatarStyle === opt.id
                      ? "border-[var(--cfm-coral)] bg-[var(--cfm-coral-soft)]"
                      : "border-[var(--cfm-border)] bg-white"
                  }`}
                >
                  <FamilyAvatar style={opt.id} size={40} />
                  <span className="text-[11px] font-semibold text-center leading-tight">
                    {opt.label.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="member-interests">
              Interests (comma separated)
            </label>
            <input
              id="member-interests"
              type="text"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="Gardening, Cricket, Cooking"
              className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-phone">
                Phone (for calling)
              </label>
              <input
                id="member-phone"
                type="tel"
                value={phoneHint}
                onChange={(e) => setPhoneHint(e.target.value)}
                placeholder="+91 ..."
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-email">
                Email (for calling)
              </label>
              <input
                id="member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="member-freq">
                Check-in (days)
              </label>
              <input
                id="member-freq"
                type="number"
                min={1}
                max={90}
                value={checkInDays}
                onChange={(e) => setCheckInDays(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="member-notes">
              Notes
            </label>
            <textarea
              id="member-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {mode === "edit" && initial ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-[var(--cfm-coral-border)] text-[var(--cfm-coral-danger)] hover:bg-[var(--cfm-coral-soft)] text-sm font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {deleting ? "Removing..." : "Remove"}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
