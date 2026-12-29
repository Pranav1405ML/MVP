"use client";

import React from "react";
import Link from "next/link";
import { CalendarPlus, Edit3, MapPin, Phone, Volume2 } from "lucide-react";
import { FamilyMember } from "@/lib/types";
import { formatRelativeDays, getLanguageMeta } from "@/lib/languages";
import { speakWithBrowser } from "@/lib/speech";
import { FamilyAvatar } from "./FamilyAvatar";

const CARD_SURFACES: Record<
  string,
  {
    bg: string;
    border: string;
    pillBg: string;
    pillText: string;
    btnClass: string;
    ink: string;
  }
> = {
  "warm-mom": {
    bg: "#FFE1D1",
    border: "#F3BCA0",
    pillBg: "#FFF8ED",
    pillText: "#6D2111",
    btnClass: "bg-[#355C46] hover:bg-[#294A37] text-[#FFF8ED] shadow-[0_6px_16px_-4px_rgba(53,92,70,0.45),0_2px_0_#1E3829]",
    ink: "#2B221D",
  },
  "warm-dad": {
    bg: "#FFE69C",
    border: "#EAC864",
    pillBg: "#FFF8ED",
    pillText: "#5A3B00",
    btnClass: "bg-[#355C46] hover:bg-[#294A37] text-[#FFF8ED] shadow-[0_6px_16px_-4px_rgba(53,92,70,0.45),0_2px_0_#1E3829]",
    ink: "#2B221D",
  },
  "warm-grandma": {
    bg: "#C9DFB6",
    border: "#A6C58D",
    pillBg: "#FFF8ED",
    pillText: "#22412F",
    btnClass: "bg-[#F47B62] hover:bg-[#E66449] text-[#FFFBF4] shadow-[0_6px_16px_-4px_rgba(244,123,98,0.45),0_2px_0_#C4472D]",
    ink: "#1E3226",
  },
  "warm-sister": {
    bg: "#F8D1D7",
    border: "#E6AAB4",
    pillBg: "#FFF8ED",
    pillText: "#631F30",
    btnClass: "bg-[#355C46] hover:bg-[#294A37] text-[#FFF8ED] shadow-[0_6px_16px_-4px_rgba(53,92,70,0.45),0_2px_0_#1E3829]",
    ink: "#2B221D",
  },
  "warm-uncle": {
    bg: "#CBE4F9",
    border: "#A0C8EB",
    pillBg: "#FFF8ED",
    pillText: "#1C476B",
    btnClass: "bg-[#F47B62] hover:bg-[#E66449] text-[#FFFBF4] shadow-[0_6px_16px_-4px_rgba(244,123,98,0.45),0_2px_0_#C4472D]",
    ink: "#1B2C3B",
  },
  "warm-friend": {
    bg: "#DDD3F5",
    border: "#BFB0E6",
    pillBg: "#FFF8ED",
    pillText: "#38236B",
    btnClass: "bg-[#355C46] hover:bg-[#294A37] text-[#FFF8ED] shadow-[0_6px_16px_-4px_rgba(53,92,70,0.45),0_2px_0_#1E3829]",
    ink: "#251B3D",
  },
};

export function FamilyCard({
  member,
  seniorMode = false,
}: {
  member: FamilyMember;
  seniorMode?: boolean;
}) {
  const lang = getLanguageMeta(member.preferred_language);
  const lastSpoken = formatRelativeDays(member.last_contact_at);
  const surface = CARD_SURFACES[member.avatar_style] ?? CARD_SURFACES["warm-mom"];

  return (
    <article
      className={`rounded-[28px] border-2 p-5 sm:p-6 flex flex-col justify-between home-card-hover shadow-[var(--shadow-card)] ${
        seniorMode ? "border-[var(--fm-ink)]" : ""
      }`}
      style={{
        backgroundColor: surface.bg,
        borderColor: seniorMode ? "var(--fm-ink)" : surface.border,
        color: surface.ink,
      }}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="relative shrink-0">
            <div className="rounded-full p-1 bg-[#FFF8ED] shadow-[var(--shadow-soft)]">
              <FamilyAvatar
                style={member.avatar_style}
                size={seniorMode ? 80 : 68}
                className="!rounded-full !ring-0 !shadow-none"
              />
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-[#FFF8ED] ${
                member.checkin_due ? "bg-[#F47B62]" : "bg-[#355C46]"
              }`}
              title={member.checkin_due ? "Ready for a hello" : "Recently connected"}
            />
          </div>

          <span
            className={`rounded-full font-bold shadow-xs ${
              seniorMode ? "px-3.5 py-1 text-sm" : "px-3 py-1 text-xs"
            }`}
            style={{
              backgroundColor: surface.pillBg,
              color: surface.pillText,
            }}
          >
            {lang.nativeName}
          </span>
        </div>

        <div className="mt-4">
          <h3
            className={`font-display font-extrabold leading-tight truncate ${
              seniorMode ? "text-2xl sm:text-3xl" : "text-2xl"
            }`}
          >
            {member.name}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
            <span className={`font-bold opacity-80 ${seniorMode ? "text-lg" : "text-sm"}`}>
              {member.relationship}
            </span>
            {member.location && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold opacity-75">
                <MapPin className="w-3.5 h-3.5" />
                {member.location}
              </span>
            )}
          </div>
        </div>

        {/* Last hello context */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-[16px] bg-[#FFF8ED]/72 px-3.5 py-2.5 text-xs font-semibold">
          <span className="opacity-80">
            Last call:{" "}
            <strong className="font-mono-label font-bold">{lastSpoken}</strong>
          </span>
          {member.checkin_due ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#F47B62] text-[#FFFBF4] text-[11px] font-bold">
              Say hello
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-[#355C46]/15 text-[#22412F] text-[11px] font-bold">
              Every {member.check_in_frequency_days}d
            </span>
          )}
        </div>

        {!seniorMode && member.interests.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {member.interests.slice(0, 3).map((interest) => (
              <span
                key={interest}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF8ED]/60 text-[#2B221D]"
              >
                {interest}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Prominent One-Tap Calling Actions */}
      <div className="mt-5 space-y-2.5">
        <Link
          href={`/call/${member.id}`}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-full font-bold transition-all ${surface.btnClass} ${
            seniorMode ? "py-4 px-6 text-xl" : "py-3.5 px-5 text-sm"
          }`}
        >
          <Phone className={seniorMode ? "w-6 h-6" : "w-4 h-4"} />
          Call {member.name.split(" ")[0]}
        </Link>

        {seniorMode ? (
          <button
            type="button"
            onClick={() =>
              speakWithBrowser(`${member.name}, ${member.relationship}`, "en-IN")
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#2B221D] bg-[#FFF8ED] text-[#2B221D] font-bold py-3 px-4 text-base cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
            Read Aloud
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/family/${member.id}/edit`}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFF8ED]/75 hover:bg-[#FFF8ED] text-[#2B221D] text-xs font-bold py-2 px-3"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </Link>
            <Link
              href={`/reminders?member=${member.id}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFF8ED]/75 hover:bg-[#FFF8ED] text-[#2B221D] text-xs font-bold py-2 px-3"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Remind
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
