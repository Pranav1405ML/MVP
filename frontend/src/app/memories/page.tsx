"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookHeart,
  ChefHat,
  FileText,
  Heart,
  ImagePlus,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { api, resolveMediaUrl } from "@/lib/api";
import { formatFriendlyDate } from "@/lib/languages";
import { playBase64AudioOrBrowser } from "@/lib/speech";
import {
  FamilyMember,
  MemoryEntry,
  MemoryMediaItem,
  MemoryType,
} from "@/lib/types";
import { useApp } from "@/components/AppContext";

const TYPE_META: Record<
  MemoryType,
  {
    label: string;
    badgeClass: string;
    cardBg: string;
    cardBorder: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  general: {
    label: "Moment",
    badgeClass: "bg-[#FFF8ED] text-[var(--fm-lavender-ink)]",
    cardBg: "#DDD3F5",
    cardBorder: "#C1B1E8",
    icon: BookHeart,
  },
  story: {
    label: "Story & Blessing",
    badgeClass: "bg-[#FFF8ED] text-[var(--fm-sun-ink)]",
    cardBg: "#FFEAAC",
    cardBorder: "#EDD074",
    icon: Sparkles,
  },
  recipe: {
    label: "Family Recipe",
    badgeClass: "bg-[#FFF8ED] text-[var(--fm-coral-ink)]",
    cardBg: "#FFE1D1",
    cardBorder: "#F3BCA0",
    icon: ChefHat,
  },
  care_note: {
    label: "Care & Health",
    badgeClass: "bg-[#FFF8ED] text-[var(--fm-forest)]",
    cardBg: "#C9DFB6",
    cardBorder: "#A3C48A",
    icon: Stethoscope,
  },
};

const REACTION_EMOJIS = ["❤️", "🙏", "😊"];

export default function MemoriesPage() {
  const { user } = useApp();
  const senior = Boolean(user?.senior_mode);

  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [filterMember, setFilterMember] = useState<string>("");
  const [filterType, setFilterType] = useState<MemoryType | "">("");
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [memoryType, setMemoryType] = useState<MemoryType>("story");
  const [mood, setMood] = useState("warm");
  const [uploadedMedia, setUploadedMedia] = useState<MemoryMediaItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [callerConsent, setCallerConsent] = useState(false);
  const [calleeConsent, setCalleeConsent] = useState(false);
  const [genSummary, setGenSummary] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [playingMemoryId, setPlayingMemoryId] = useState<string | null>(null);
  const [attachingId, setAttachingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      api.listMemories(
        filterMember || undefined,
        filterType ? filterType : undefined
      ),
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
  }, [filterMember, filterType, user]);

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

  const handleAttachExistingMedia = async (
    memoryId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = "";
    setAttachingId(memoryId);
    try {
      const saved = await api.uploadMemoryMedia(files);
      const updated = await api.attachMemoryMedia(memoryId, saved);
      setMemories((prev) => prev.map((m) => (m.id === memoryId ? updated : m)));
    } finally {
      setAttachingId(null);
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
        memory_type: memoryType,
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

  const handleReact = async (memoryId: string, emoji: string) => {
    const updated = await api.reactToMemory(memoryId, emoji);
    setMemories((prev) => prev.map((m) => (m.id === memoryId ? updated : m)));
  };

  const handleListenStory = async (entry: MemoryEntry) => {
    const attachedAudio = entry.media?.find((m) => m.media_type === "audio");
    if (attachedAudio) {
      const audio = new Audio(resolveMediaUrl(attachedAudio.url));
      setPlayingMemoryId(entry.id);
      audio.onended = () => setPlayingMemoryId(null);
      audio.onerror = () => setPlayingMemoryId(null);
      await audio.play().catch(() => setPlayingMemoryId(null));
      return;
    }
    setPlayingMemoryId(entry.id);
    try {
      const res = await api.listenToMemory(entry.id);
      await playBase64AudioOrBrowser({
        audioBase64: res.audio_base64,
        mimeType: res.audio_mime_type,
        text: res.text_spoken,
        language: res.language,
        useBrowserFallback: res.use_browser_speech_fallback,
      });
    } finally {
      setPlayingMemoryId(null);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-7 animate-warm-fade-up">
      {/* Scrapbook Photographic Hero Banner */}
      <section className="relative overflow-hidden rounded-[36px] min-h-[210px] sm:min-h-[240px] flex items-end shadow-[var(--shadow-lift)] bg-[var(--fm-forest)]">
        <img
          src="/images/memories-banner.jpg"
          alt="Family photo album and keepsakes on a sunlit linen table"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2B221D]/85 via-[#2B221D]/38 to-transparent" />
        <div className="relative z-10 w-full p-6 sm:p-9 flex flex-wrap items-end justify-between gap-4 text-[#FFF8ED]">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--fm-lavender)] text-[var(--fm-lavender-ink)] text-[11px] font-extrabold uppercase tracking-wider">
              <BookHeart className="w-3.5 h-3.5" />
              Shared Scrapbook
            </span>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold leading-tight">
              {senior ? "Memory Book" : "Family Memories"}
            </h1>
            {!senior && (
              <p className="text-sm sm:text-base text-[#FFF8ED]/90 max-w-xl">
                Stories, recipes, voice blessings, and favorite snapshots — like flipping through a cherished family album.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!senior && members.length > 0 && (
              <select
                value={filterMember}
                onChange={(e) => setFilterMember(e.target.value)}
                className="rounded-full bg-[#FFF8ED] text-[var(--fm-ink)] px-4 py-2.5 text-sm font-bold shadow-sm cursor-pointer"
              >
                <option value="">All Loved Ones</option>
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
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full home-btn-coral text-sm font-bold cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Save a Memory
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Type Filter Tabs */}
      {!senior && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: "", label: "All" },
            { id: "story", label: "Stories & Blessings" },
            { id: "recipe", label: "Family Recipes" },
            { id: "care_note", label: "Care & Health" },
            { id: "general", label: "Moments" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id as MemoryType | "")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                filterType === tab.id
                  ? "bg-[var(--cfm-navy)] text-white border-[var(--cfm-navy)]"
                  : "bg-[var(--cfm-paper)] text-[var(--cfm-navy-muted)] border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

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

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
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

            <select
              value={memoryType}
              onChange={(e) => setMemoryType(e.target.value as MemoryType)}
              className="rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm font-semibold"
            >
              <option value="story">Story / Blessing</option>
              <option value="recipe">Family Recipe</option>
              <option value="care_note">Care &amp; Health Note</option>
              <option value="general">Moment</option>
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
            rows={3}
            required
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              memoryType === "recipe"
                ? "Ingredients and cooking tips..."
                : memoryType === "care_note"
                ? "Doctor advice, medicine or follow-up details..."
                : "Write the story or memory..."
            }
            className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2 text-sm"
          />

          <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-dashed border-[var(--cfm-border)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">Photos, Video, Audio &amp; Documents</p>
                <p className="text-xs text-[var(--cfm-navy-muted)]">
                  Attach up to 6 pictures, videos, audio clips, or PDFs/docs (15 MB max each).
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--cfm-border)] bg-white text-xs font-bold cursor-pointer hover:bg-[var(--cfm-paper)]">
                <ImagePlus className="w-4 h-4 text-[var(--cfm-coral)]" />
                {uploadingMedia ? "Uploading..." : "Add Media"}
                <input
                  type="file"
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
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
                    ) : item.media_type === "audio" ? (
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
                    ) : (
                      <div className="p-3 pt-6 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-[var(--cfm-coral)] shrink-0" />
                        <span className="text-xs font-semibold truncate">{item.filename}</span>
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
              Extract structured summary ({TYPE_META[memoryType].label})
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
        <div className="h-56 rounded-[32px] bg-[var(--fm-lavender)]/60 animate-pulse" />
      ) : memories.length === 0 ? (
        <div className="rounded-[32px] bg-[var(--fm-lavender)] border-2 border-[#C1B1E8] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-center shadow-[var(--shadow-card)]">
          <div className="md:col-span-5 h-60 md:h-full">
            <img
              src="/images/empty-memories.jpg"
              alt="Open family scrapbook waiting for your first moment"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-8 sm:p-10 space-y-4">
            <h2 className="font-display text-3xl font-extrabold text-[var(--fm-ink)]">
              {members.length === 0
                ? "Your family story starts here."
                : "No memories yet. Save your first little moment!"}
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--fm-ink-2)] max-w-md">
              {members.length === 0
                ? "Add a family member or accept a shared memory to start filling your scrapbook."
                : "Capture a story, a family recipe, or a voice blessing you never want to forget."}
            </p>
            {members.length === 0 ? (
              <Link
                href="/family/new"
                className="inline-block px-7 py-3.5 rounded-full home-btn-forest text-sm font-bold"
              >
                Add Family Member
              </Link>
            ) : (
              !senior && (
                <button
                  type="button"
                  onClick={() => setShowAdd(true)}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full home-btn-coral text-sm font-bold cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  Save Your First Memory
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {memories.map((entry) => {
            const typeInfo = TYPE_META[entry.memory_type || "general"];
            const TypeIcon = typeInfo.icon;
            const isShared = Boolean(entry.shared_user_id);
            const sharedByOther = entry.user_id !== user?.id;

            return (
              <article
                key={entry.id}
                className={`rounded-[30px] border-2 p-5 sm:p-7 space-y-4 shadow-[var(--shadow-card)] ${
                  senior ? "border-[var(--fm-ink)]" : ""
                }`}
                style={{
                  backgroundColor: typeInfo.cardBg,
                  borderColor: senior ? "var(--fm-ink)" : typeInfo.cardBorder,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--cfm-navy-muted)]">
                      <span className="text-[var(--cfm-coral)] font-bold">
                        {sharedByOther ? entry.shared_by_name : entry.member_name}
                      </span>
                      <span>•</span>
                      <span>{formatFriendlyDate(entry.created_at)}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${typeInfo.badgeClass}`}
                      >
                        <TypeIcon className="w-3 h-3" />
                        {typeInfo.label}
                      </span>
                      {isShared && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--cfm-navy-wash)] text-[var(--cfm-navy)]">
                          <Users className="w-3 h-3" />
                          {sharedByOther
                            ? `Shared by ${entry.shared_by_name}`
                            : `Shared with ${entry.shared_with_name || entry.member_name}`}
                        </span>
                      )}
                    </div>
                    <h2 className={`font-display font-bold ${senior ? "text-2xl" : "text-xl"}`}>
                      {entry.title}
                    </h2>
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
                        title="Delete or revoke memory"
                        className="p-2 rounded-[10px] text-[var(--cfm-coral-danger)] hover:bg-[var(--cfm-coral-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Big Senior Play Button (also handy for everyone) */}
                <button
                  type="button"
                  onClick={() => handleListenStory(entry)}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-[12px] font-bold cursor-pointer transition-colors ${
                    senior
                      ? "bg-[var(--cfm-coral)] text-white px-6 py-4 text-lg w-full"
                      : "bg-[var(--cfm-cream)] border border-[var(--cfm-border)] hover:bg-[var(--cfm-sand)] text-[var(--cfm-navy)] px-4 py-2 text-xs"
                  }`}
                >
                  <Volume2 className={senior ? "w-6 h-6" : "w-4 h-4"} />
                  {playingMemoryId === entry.id ? "Playing..." : "Play Story"}
                </button>

                {entry.ai_summary && (
                  <p className={`rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3.5 font-medium ${senior ? "text-lg" : "text-sm"}`}>
                    {entry.ai_summary}
                  </p>
                )}

                {/* Structured Recipe / Care Note / Story Cards */}
                {entry.memory_type === "recipe" &&
                  (entry.structured_data?.ingredients?.length ||
                    entry.structured_data?.steps?.length) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[12px] bg-[var(--cfm-coral-wash)] border border-[var(--cfm-coral-tint)] p-3.5 text-sm">
                      {entry.structured_data.ingredients &&
                        entry.structured_data.ingredients.length > 0 && (
                          <div>
                            <div className="text-xs font-bold uppercase text-[var(--cfm-coral-ink)] mb-1">
                              Ingredients
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-xs">
                              {entry.structured_data.ingredients.map((ing, idx) => (
                                <li key={idx}>{ing}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      {entry.structured_data.steps &&
                        entry.structured_data.steps.length > 0 && (
                          <div>
                            <div className="text-xs font-bold uppercase text-[var(--cfm-coral-ink)] mb-1">
                              Steps
                            </div>
                            <ol className="list-decimal pl-4 space-y-0.5 text-xs">
                              {entry.structured_data.steps.map((step, idx) => (
                                <li key={idx}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                    </div>
                  )}

                {entry.memory_type === "care_note" &&
                  entry.structured_data?.action_items &&
                  entry.structured_data.action_items.length > 0 && (
                    <div className="rounded-[12px] bg-[var(--cfm-sage-soft)] border border-[var(--cfm-sage-border)] p-3.5 text-xs space-y-1">
                      <div className="font-bold uppercase text-[var(--cfm-sage-ink)]">
                        Care Follow-Ups
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[var(--cfm-navy)]">
                        {entry.structured_data.action_items.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                <p className={`text-[var(--cfm-navy-muted)] whitespace-pre-line ${senior ? "text-base" : "text-sm"}`}>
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
                      if (item.media_type === "audio") {
                        return (
                          <div
                            key={item.id}
                            className="rounded-[12px] border border-[var(--cfm-border)] bg-[var(--cfm-cream)] p-3 space-y-1.5"
                          >
                            <p className="text-xs font-semibold truncate">{item.filename}</p>
                            <audio src={src} controls className="w-full" />
                          </div>
                        );
                      }
                      return (
                        <a
                          key={item.id}
                          href={src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-[12px] border border-[var(--cfm-border)] bg-[var(--cfm-cream)] hover:bg-[var(--cfm-sand)] p-3 flex items-center gap-2.5"
                        >
                          <FileText className="w-5 h-5 text-[var(--cfm-coral)] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{item.filename}</p>
                            <p className="text-[11px] text-[var(--cfm-navy-muted)]">Open document</p>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                )}

                {/* Shared Reactions & Two-Way Photo/Voice Addition */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--cfm-border)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {REACTION_EMOJIS.map((emoji) => {
                      const count =
                        entry.reactions?.filter((r) => r.emoji === emoji).length || 0;
                      const mine = entry.reactions?.some(
                        (r) => r.emoji === emoji && r.user_id === user?.id
                      );
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleReact(entry.id, emoji)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                            mine
                              ? "bg-[var(--cfm-coral-soft)] border-[var(--cfm-coral)]"
                              : "bg-white border-[var(--cfm-border)] hover:bg-[var(--cfm-cream)]"
                          }`}
                        >
                          <span>{emoji}</span>
                          {count > 0 && <span>{count}</span>}
                        </button>
                      );
                    })}
                  </div>

                  {!senior && (
                    <label className="inline-flex items-center gap-1 text-xs font-bold text-[var(--cfm-navy-muted)] hover:text-[var(--cfm-navy)] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[var(--cfm-coral)]" />
                      {attachingId === entry.id ? "Uploading..." : "Add Photo / Audio"}
                      <input
                        type="file"
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                        multiple
                        className="hidden"
                        onChange={(e) => handleAttachExistingMedia(entry.id, e)}
                      />
                    </label>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
