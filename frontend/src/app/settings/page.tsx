"use client";

import React, { useState } from "react";
import { Check, Eye, Mail, Radio, Save, Send, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { LANGUAGES } from "@/lib/languages";
import { speakWithBrowser } from "@/lib/speech";
import { EmailSendResult, LanguageCode } from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { ModeBadge } from "@/components/ModeBadge";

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
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="font-display text-3xl font-bold">Settings</h1>

      <section className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2 font-display text-lg font-bold">
          <Eye className="w-5 h-5 text-[var(--cfm-coral)]" />
          Accessibility
        </div>

        <label className="flex items-center justify-between gap-4 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-4 cursor-pointer">
          <span className="font-bold text-sm">Senior Mode (large text & buttons)</span>
          <input
            type="checkbox"
            checked={user.senior_mode}
            onChange={(e) =>
              updateSettings({
                senior_mode: e.target.checked,
                high_contrast: e.target.checked ? true : user.high_contrast,
              })
            }
            className="w-5 h-5 accent-[var(--cfm-coral)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-4 cursor-pointer">
          <span className="font-bold text-sm">High Contrast</span>
          <input
            type="checkbox"
            checked={user.high_contrast}
            onChange={(e) => updateSettings({ high_contrast: e.target.checked })}
            className="w-5 h-5 accent-[var(--cfm-coral)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-4 cursor-pointer">
          <span className="font-bold text-sm">Auto-Play Translated Voice</span>
          <input
            type="checkbox"
            checked={user.auto_play_translated_tts}
            onChange={(e) =>
              updateSettings({ auto_play_translated_tts: e.target.checked })
            }
            className="w-5 h-5 accent-[var(--cfm-coral)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-4 cursor-pointer">
          <span className="font-bold text-sm">Show Indian Festivals on Calendar</span>
          <input
            type="checkbox"
            checked={user.show_festival_reminders}
            onChange={(e) =>
              updateSettings({ show_festival_reminders: e.target.checked })
            }
            className="w-5 h-5 accent-[var(--cfm-coral)]"
          />
        </label>

        <button
          type="button"
          onClick={() => speakWithBrowser("Voice playback ready.", "en-IN")}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-bold cursor-pointer"
        >
          <Volume2 className="w-4 h-4 text-[var(--cfm-coral)]" />
          Test Voice
        </button>
      </section>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display text-lg font-bold">Account</div>
          <span className="text-xs text-[var(--cfm-navy-muted)]">
            {user.email} • {user.phone}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">Name</label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setDraftName(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">City</label>
            <input
              type="text"
              value={userCity}
              onChange={(e) => setDraftCity(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Language</label>
            <select
              value={userLang}
              onChange={(e) => setDraftLang(e.target.value as LanguageCode)}
              className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--cfm-sage)]">
              <Check className="w-4 h-4" /> Saved
            </span>
          )}
        </div>
      </form>

      <section className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold">
            <Mail className="w-5 h-5 text-[var(--cfm-coral)]" />
            Email Notifications (Free SMTP)
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              systemStatus?.email_live
                ? "bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)]"
                : "bg-[var(--cfm-marigold-soft)] text-[var(--cfm-marigold-ink)]"
            }`}
          >
            {systemStatus?.email_live
              ? `Connected (${systemStatus.smtp_sender})`
              : "Add SMTP_USER & SMTP_PASSWORD in .env"}
          </span>
        </div>

        <label className="flex items-center justify-between gap-4 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-4 cursor-pointer">
          <span className="font-bold text-sm">
            Receive call alerts, postcards, shared memories &amp; reminders by email
          </span>
          <input
            type="checkbox"
            checked={user.email_notifications}
            onChange={(e) =>
              updateSettings({ email_notifications: e.target.checked })
            }
            className="w-5 h-5 accent-[var(--cfm-coral)]"
          />
        </label>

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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 text-[var(--cfm-coral)]" />
            {testingEmail ? "Sending..." : `Send Test Email to ${user.email}`}
          </button>

          {emailResult && (
            <span
              className={`text-xs font-semibold ${
                emailResult.sent ? "text-[var(--cfm-sage-ink)]" : "text-[var(--cfm-coral-ink)]"
              }`}
            >
              {emailResult.note}
            </span>
          )}
        </div>
      </section>

      <section className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-display text-lg font-bold">
          <Radio className="w-5 h-5 text-[var(--cfm-sage)]" />
          Voice Engine
        </div>
        {systemStatus && <ModeBadge mode={systemStatus.mode} />}
      </section>
    </div>
  );
}
