"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookHeart,
  Heart,
  ImagePlus,
  PlusCircle,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api, resolveMediaUrl } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { FamilyMember, MemoryEntry, MemoryMediaItem } from "@/lib/types";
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
  const [uploadedMedia, setUploadedMedia] = useState<MemoryMediaItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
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

  const handleMediaSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = "";

    if (uploadedMedia.length + files.length > 6) {
      setFormError("You can attach up to 6 media files per memory.");
      return;
    }

    setUploadingMedia(true);
    setFormError(null);
    try {
      const saved = await api.uploadMemoryMedia(files);
      setUploadedMedia((prev) => [...prev, ...saved]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not upload media.");
    } finally {
      setUploadingMedia(false);
    }
  };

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
        media: uploadedMedia,
        caller_consent: callerConsent,
        callee_consent: calleeConsent,
        generate_ai_summary: genSummary,
      });
      setMemories((prev) => [created, ...prev]);
      setShowAdd(false);
      setTitle("");
      setNotes("");
      setUploadedMedia([]);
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
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm font-semibold"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer"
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
          className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-4"
        >
          {formError && (
            <div className="rounded-[10px] bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)] px-4 py-2 text-xs font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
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
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
            />

            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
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
            className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
          />

          <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-dashed border-[var(--cfm-border)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">Photos &amp; Media (optional)</p>
                <p className="text-xs text-[var(--cfm-navy-muted)]">
                  Upload up to 6 pictures, videos, or audio clips (max 15 MB each).
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-bold cursor-pointer hover:bg-[var(--cfm-paper)]">
                <ImagePlus className="w-4 h-4 text-[var(--cfm-coral)]" />
                {uploadingMedia ? "Uploading..." : "Add Media"}
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  multiple
                  disabled={uploadingMedia || uploadedMedia.length >= 6}
                  onChange={handleMediaSelect}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedMedia.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {uploadedMedia.map((item) => (
                  <div
                    key={item.id}
                    className="relative rounded-[10px] border border-[var(--cfm-border)] bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setUploadedMedia((prev) =>
                          prev.filter((m) => m.id !== item.id)
                        )
                      }
                      aria-label={`Remove ${item.filename}`}
                      className="absolute top-1.5 right-1.5 z-10 p-1 rounded-full bg-black/65 text-white hover:bg-black cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {item.media_type === "image" ? (
                      <img
                        src={resolveMediaUrl(item.url)}
                        alt={item.filename}
                        className="w-full h-24 object-cover"
                      />
                    ) : item.media_type === "video" ? (
                      <video
                        src={resolveMediaUrl(item.url)}
                        className="w-full h-24 object-cover bg-black"
                        controls
                      />
                    ) : (
                      <div className="p-2.5 pt-6 space-y-1">
                        <p className="text-[11px] font-semibold truncate">
                          {item.filename}
                        </p>
                        <audio
                          src={resolveMediaUrl(item.url)}
                          controls
                          className="w-full h-8"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 space-y-2">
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
              className="px-4 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !callerConsent || !calleeConsent}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Heart className="w-4 h-4" />
              Save
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      ) : members.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-3">
          <BookHeart className="w-9 h-9 mx-auto text-[var(--cfm-coral)]" />
          <p className="font-semibold">Add a family member to start saving shared memories.</p>
          <Link
            href="/family/new"
            className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Add Family Member
          </Link>
        </div>
      ) : memories.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-2">
          <BookHeart className="w-9 h-9 mx-auto text-[var(--cfm-coral)]" />
          <p className="font-semibold">No memories saved yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {memories.map((entry) => (
            <article
              key={entry.id}
              className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm space-y-2.5"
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
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Consented
                  </span>
                  {!senior && (
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      className="p-2 rounded-[10px] text-[var(--cfm-coral-danger)] hover:bg-[var(--cfm-coral-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {entry.ai_summary && (
                <p className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 text-sm font-medium">
                  {entry.ai_summary}
                </p>
              )}

              <p className="text-sm text-[var(--cfm-navy-muted)] whitespace-pre-line">
                {entry.notes}
              </p>

              {entry.media && entry.media.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                  {entry.media.map((item) => {
                    const src = resolveMediaUrl(item.url);
                    if (item.media_type === "image") {
                      return (
                        <a
                          key={item.id}
                          href={src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-[12px] overflow-hidden border border-[var(--cfm-border)] bg-white"
                        >
                          <img
                            src={src}
                            alt={item.filename}
                            className="w-full h-48 object-cover"
                          />
                        </a>
                      );
                    }
                    if (item.media_type === "video") {
                      return (
                        <div
                          key={item.id}
                          className="rounded-[12px] overflow-hidden border border-[var(--cfm-border)] bg-black"
                        >
                          <video src={src} controls className="w-full h-48 object-cover" />
                        </div>
                      );
                    }
                    return (
                      <div
                        key={item.id}
                        className="rounded-[12px] border border-[var(--cfm-border)] bg-[var(--cfm-cream)] p-3 space-y-1.5"
                      >
                        <p className="text-xs font-semibold truncate">{item.filename}</p>
                        <audio src={src} controls className="w-full" />
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
