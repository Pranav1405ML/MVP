"use client";

import React, { useState } from "react";
import { Check, Eye, Mail, Radio, Save, Send, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { LANGUAGES } from "@/lib/languages";
import { speakWithBrowser } from "@/lib/speech";
import { EmailSendResult, LanguageCode } from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { ModeBadge } from "@/components/ModeBadge";

function WarmToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-[18px] bg-[var(--fm-ivory)] border border-[var(--fm-border)] hover:border-[var(--fm-border-strong)] p-4 cursor-pointer transition-colors">
      <div>
        <div className="font-bold text-sm sm:text-base text-[var(--fm-ink)]">{title}</div>
        <p className="text-xs text-[var(--fm-muted)] mt-0.5">{description}</p>
      </div>
      <div className="relative shrink-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <div className="w-12 h-7 rounded-full bg-[var(--fm-sand)] border border-[var(--fm-border-strong)] peer-checked:bg-[var(--fm-leaf)] peer-checked:border-[var(--fm-leaf)] transition-colors" />
        <div className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
      </div>
    </label>
  );
}

export default function SettingsPage() {
  const { user, systemStatus, updateSettings } = useApp();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftCity, setDraftCity] = useState<string | null>(null);
  const [draftLang, setDraftLang] = useState<LanguageCode | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailResult, setEmailResult] = useState<EmailSendResult | null>(null);

  if (!user) return null;

  const userName = draftName ?? user.name;
  const userCity = draftCity ?? user.city;
  const userLang = draftLang ?? user.preferred_language;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      name: userName.trim() || user.name,
      city: userCity.trim(),
      preferred_language: userLang,
    });
    setDraftName(null);
    setDraftCity(null);
    setDraftLang(null);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-warm-fade-up">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--fm-coral-deep)]">
          Preferences
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--fm-muted)]">
          Make Famili feel comfortable for everyone in your family.
        </p>
      </div>

      {/* Accessibility & Senior Mode — warm sunshine-tinted band */}
      <section className="rounded-[30px] bg-[var(--fm-sun-soft)] border-2 border-[#ECC962] p-6 sm:p-7 space-y-3.5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2.5 font-display text-xl font-extrabold text-[var(--fm-ink)]">
          <div className="w-9 h-9 rounded-[12px] bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] flex items-center justify-center">
            <Eye className="w-5 h-5" />
          </div>
          Accessibility &amp; Comfort
        </div>

        <WarmToggleRow
          title="Senior Mode"
          description="Bigger text, larger tap targets, simplified navigation, and extra-clear contrast."
          checked={user.senior_mode}
          onChange={(next) =>
            updateSettings({
              senior_mode: next,
              high_contrast: next ? true : user.high_contrast,
            })
          }
        />

        <WarmToggleRow
          title="High Contrast"
          description="Sharper ink and stronger borders for easier reading in bright light."
          checked={user.high_contrast}
          onChange={(next) => updateSettings({ high_contrast: next })}
        />

        <WarmToggleRow
          title="Auto-Play Translated Voice"
          description="Speak incoming translated messages aloud automatically during calls."
          checked={user.auto_play_translated_tts}
          onChange={(next) => updateSettings({ auto_play_translated_tts: next })}
        />

        <WarmToggleRow
          title="Show Indian Festivals on Calendar"
          description="Highlight major family festivals and celebrations on your planner."
          checked={user.show_festival_reminders}
          onChange={(next) => updateSettings({ show_festival_reminders: next })}
        />

        <button
          type="button"
          onClick={() => speakWithBrowser("Voice playback ready.", "en-IN")}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[var(--fm-border)] bg-[var(--fm-ivory)] hover:bg-[var(--fm-sand)] text-xs font-bold cursor-pointer"
        >
          <Volume2 className="w-4 h-4 text-[var(--fm-coral)]" />
          Test Voice Playback
        </button>
      </section>

      {/* Account & Language — warm peach surface */}
      <form onSubmit={handleSaveProfile} className="rounded-[30px] bg-[var(--fm-peach)] border-2 border-[#F3BCA0] p-6 sm:p-7 space-y-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display text-xl font-extrabold text-[var(--fm-ink)]">
            Account &amp; Language
          </div>
          <span className="text-xs font-medium text-[var(--fm-muted)]">
            {user.email} • {user.phone}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]">
              Name
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setDraftName(e.target.value)}
              className="w-full rounded-[14px] border border-[var(--fm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]">
              City
            </label>
            <input
              type="text"
              value={userCity}
              onChange={(e) => setDraftCity(e.target.value)}
              className="w-full rounded-[14px] border border-[var(--fm-border)] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--fm-ink-2)]">
              Language
            </label>
            <select
              value={userLang}
              onChange={(e) => setDraftLang(e.target.value as LanguageCode)}
              className="w-full rounded-[14px] border border-[var(--fm-border)] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--fm-coral)]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full home-btn-coral text-sm font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Changes
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--fm-leaf-ink)]">
              <Check className="w-4 h-4" /> Saved warmly
            </span>
          )}
        </div>
      </form>

      {/* Email Notifications — sage green surface */}
      <section className="rounded-[30px] bg-[var(--fm-sage-soft)] border-2 border-[#A6C58D] p-6 sm:p-7 space-y-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 font-display text-xl font-extrabold text-[var(--fm-ink)]">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--fm-sky-soft)] text-[var(--fm-sky-ink)] flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            Email Notifications
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              systemStatus?.email_live
                ? "bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)]"
                : "bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)]"
            }`}
          >
            {systemStatus?.email_live
              ? `Connected (${systemStatus.smtp_sender})`
              : "Add SMTP_USER & SMTP_PASSWORD in .env"}
          </span>
        </div>

        <WarmToggleRow
          title="Gentle email updates"
          description="Receive call alerts, voice postcards, shared memories, and reminders by email."
          checked={user.email_notifications}
          onChange={(next) => updateSettings({ email_notifications: next })}
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={testingEmail}
            onClick={async () => {
              setTestingEmail(true);
              try {
                const res = await api.sendTestEmail();
                setEmailResult(res);
              } finally {
                setTestingEmail(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[var(--fm-border)] bg-[var(--fm-ivory)] hover:bg-[var(--fm-sand)] text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 text-[var(--fm-coral)]" />
            {testingEmail ? "Sending..." : `Send Test Email to ${user.email}`}
          </button>

          {emailResult && (
            <span
              className={`text-xs font-semibold ${
                emailResult.sent ? "text-[var(--fm-leaf-ink)]" : "text-[var(--fm-coral-ink)]"
              }`}
            >
              {emailResult.note}
            </span>
          )}
        </div>
      </section>

      {/* Voice Engine */}
      <section className="home-card p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 font-display text-xl font-extrabold text-[var(--fm-ink)]">
          <div className="w-9 h-9 rounded-[12px] bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf)] flex items-center justify-center">
            <Radio className="w-5 h-5" />
          </div>
          Voice Engine
        </div>
        {systemStatus && <ModeBadge mode={systemStatus.mode} />}
      </section>
    </div>
  );
}
