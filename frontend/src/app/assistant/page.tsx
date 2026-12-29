"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PhoneCall, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { getLanguageMeta } from "@/lib/languages";
import { playBase64AudioOrBrowser, speakWithBrowser } from "@/lib/speech";
import { ConversationStarter, FamilyMember } from "@/lib/types";
import { useApp } from "@/components/AppContext";
import { ModeBadge } from "@/components/ModeBadge";

export default function AssistantPage() {
  const { user } = useApp();
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [contextText, setContextText] = useState("");
  const [focus, setFocus] = useState<"starter" | "silence_breaker" | "gentle_checkin">("starter");
  const [starters, setStarters] = useState<ConversationStarter[]>([]);
  const [mode, setMode] = useState<"live" | "demo">("demo");
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const handleListen = useCallback(
    async (st: ConversationStarter, lang: FamilyMember["preferred_language"]) => {
      setPlayingId(st.id);
      try {
        const tts = await api.tts({
          text: st.prompt_member_language,
          language: lang,
        });
        await playBase64AudioOrBrowser({
          audioBase64: tts.audio_base64,
          mimeType: tts.audio_mime_type,
          text: st.prompt_member_language,
          language: lang,
          useBrowserFallback: tts.use_browser_speech_fallback,
        });
      } catch {
        speakWithBrowser(st.prompt_member_language, lang);
      } finally {
        setPlayingId(null);
      }
    },
    []
  );

  useEffect(() => {
    if (!user) return;
    api.listFamily().then((list) => {
      setMembers(list);
      if (list.length > 0) setSelectedId(list[0].id);
    });
  }, [user]);

  const generate = useCallback(async () => {
    if (!selectedId || !user) return;
    setLoading(true);
    try {
      const res = await api.getConversationStarters({
        member_id: selectedId,
        context: contextText,
        mode_focus: focus,
        caller_language: user.preferred_language,
      });
      setStarters(res.starters);
      setMode(res.mode);
    } finally {
      setLoading(false);
    }
  }, [selectedId, contextText, focus, user]);

  useEffect(() => {
    if (!selectedId || !user) return;
    let cancelled = false;
    api
      .getConversationStarters({
        member_id: selectedId,
        context: contextText,
        mode_focus: focus,
        caller_language: user.preferred_language,
      })
      .then((res) => {
        if (cancelled) return;
        setStarters(res.starters);
        setMode(res.mode);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, focus, user?.preferred_language]);

  const activeMember = members.find((m) => m.id === selectedId);
  const memberLangMeta = getLanguageMeta(activeMember?.preferred_language);

  return (
    <div className="space-y-6 animate-warm-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--fm-sun-ink)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--fm-orange)]" />
            Conversation Starters
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
            Warm Prompts
          </h1>
          <p className="text-sm text-[var(--fm-muted)]">
            Thoughtful things to ask when you want a meaningful chat across languages.
          </p>
        </div>
        {members.length > 0 && <ModeBadge mode={mode} compact />}
      </div>

      {members.length === 0 ? (
        <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-10 text-center space-y-3">
          <p className="font-semibold">Add a family member first to generate conversation topics.</p>
          <Link
            href="/family/new"
            className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold"
          >
            Add Family Member
          </Link>
        </div>
      ) : (
        <>
          <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Family Member</label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm font-semibold"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({getLanguageMeta(m.preferred_language).name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Topic Type</label>
              <select
                value={focus}
                onChange={(e) =>
                  setFocus(
                    e.target.value as "starter" | "silence_breaker" | "gentle_checkin"
                  )
                }
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm font-semibold"
              >
                <option value="starter">Starters</option>
                <option value="silence_breaker">Break Silence</option>
                <option value="gentle_checkin">Check-In</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Context</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  placeholder="Optional topic"
                  className="flex-1 rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={generate}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white text-sm font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {starters.map((st, idx) => (
              <div
                key={st.id}
                className="rounded-[28px] border-2 p-6 flex flex-col justify-between space-y-4 shadow-[var(--shadow-card)] home-card-hover"
                style={{
                  backgroundColor:
                    idx % 3 === 0 ? "#FFE1D1" : idx % 3 === 1 ? "#FFEAAC" : "#DDD3F5",
                  borderColor:
                    idx % 3 === 0 ? "#F3BCA0" : idx % 3 === 1 ? "#E9C862" : "#C1B1E8",
                }}
              >
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--cfm-marigold-soft)] text-[var(--cfm-marigold-ink)]">
                    <Sparkles className="w-3 h-3" />
                    {st.topic_tag}
                  </span>
                  <p className="font-semibold text-base">{st.prompt_caller_language}</p>
                  <div className="rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)] p-3 text-sm">
                    <span className="text-[11px] font-bold text-[var(--cfm-coral-ink)] block mb-0.5">
                      {memberLangMeta.name}
                    </span>
                    {st.prompt_member_language}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={playingId === st.id}
                    onClick={() =>
                      handleListen(
                        st,
                        activeMember?.preferred_language || "hi-IN"
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[var(--cfm-border)] bg-white py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Volume2 className={`w-4 h-4 ${playingId === st.id ? "animate-pulse motion-reduce:animate-none" : ""}`} />
                    {playingId === st.id ? "Playing..." : "Listen"}
                  </button>
                  {activeMember && (
                    <Link
                      href={`/call/${activeMember.id}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[var(--cfm-navy)] text-white px-3.5 py-2 text-xs font-bold"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Call
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
