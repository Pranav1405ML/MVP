"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Heart, Save, Trash2 } from "lucide-react";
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

  const inputClass =
    "w-full rounded-[14px] border border-[var(--fm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]";

  return (
    <div className="max-w-2xl mx-auto animate-warm-fade-up">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-bold text-[var(--fm-muted)] hover:text-[var(--fm-ink)] mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Back home
      </Link>

      <div className="home-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-4 mb-6 pb-5 border-b border-[var(--fm-border)]">
          <FamilyAvatar style={avatarStyle} size={74} />
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--fm-coral-deep)]">
              <Heart className="w-3 h-3 fill-[var(--fm-coral)]" />
              Family Circle
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fm-ink)]">
              {mode === "create"
                ? "Welcome someone home"
                : `Update ${initial?.name}'s profile`}
            </h1>
            <p className="text-sm text-[var(--fm-muted)]">
              {mode === "create"
                ? "Add a loved one so calling across languages takes just one tap."
                : "Keep their language, details, and check-in rhythm up to date."}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-[14px] bg-[var(--fm-coral-soft)] border border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] px-4 py-3 text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-name">
                Name *
              </label>
              <input
                id="member-name"
                type="text"
                required
                placeholder="e.g., Maa, Dadu, Priya"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-rel">
                Relationship *
              </label>
              <input
                id="member-rel"
                type="text"
                required
                placeholder="e.g., Mother, Grandfather"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-lang">
                Preferred Language
              </label>
              <select
                id="member-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                className={inputClass}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-loc">
                City / Home
              </label>
              <input
                id="member-loc"
                type="text"
                placeholder="e.g., Jaipur, Chennai"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold mb-2 text-[var(--fm-ink-2)]">
              Choose a warm portrait
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarStyle(opt.id)}
                  className={`flex flex-col items-center gap-1.5 p-2.5 rounded-[18px] border-2 cursor-pointer transition-all ${
                    avatarStyle === opt.id
                      ? "border-[var(--fm-coral)] bg-[var(--fm-coral-soft)] shadow-xs"
                      : "border-[var(--fm-border)] bg-white hover:bg-[var(--fm-ivory-warm)]"
                  }`}
                >
                  <FamilyAvatar style={opt.id} size={42} />
                  <span className="text-[11px] font-bold text-center leading-tight text-[var(--fm-ink-2)]">
                    {opt.label.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-interests">
              Favorite topics (comma separated)
            </label>
            <input
              id="member-interests"
              type="text"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="Gardening, Cooking, Cricket, Old Songs"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-phone">
                Phone (for calling)
              </label>
              <input
                id="member-phone"
                type="tel"
                value={phoneHint}
                onChange={(e) => setPhoneHint(e.target.value)}
                placeholder="+91 ..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-email">
                Email (for calling)
              </label>
              <input
                id="member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-freq">
                Check-in (days)
              </label>
              <input
                id="member-freq"
                type="number"
                min={1}
                max={90}
                value={checkInDays}
                onChange={(e) => setCheckInDays(Number(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]" htmlFor="member-notes">
              Little notes
            </label>
            <textarea
              id="member-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Best time to call, favorite tea, or things to ask about..."
              className={inputClass}
            />
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--fm-border)]">
            {mode === "edit" && initial ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[var(--fm-coral-border)] text-[var(--cfm-coral-danger)] hover:bg-[var(--fm-coral-soft)] text-sm font-bold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {deleting ? "Removing..." : "Remove"}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="px-5 py-2.5 rounded-full border border-[var(--fm-border)] bg-[var(--fm-ivory)] hover:bg-[var(--fm-sand)] text-sm font-bold text-[var(--fm-ink-2)]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full home-btn-coral text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save to Family"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
