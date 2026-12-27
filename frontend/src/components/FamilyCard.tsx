"use client";

import React from "react";
import Link from "next/link";
import { CalendarPlus, Edit3, MapPin, Phone, Volume2 } from "lucide-react";
import { FamilyMember } from "@/lib/types";
import { formatRelativeDays, getLanguageMeta } from "@/lib/languages";
import { speakWithBrowser } from "@/lib/speech";
import { FamilyAvatar } from "./FamilyAvatar";

export function FamilyCard({
  member,
  seniorMode = false,
}: {
  member: FamilyMember;
  seniorMode?: boolean;
}) {
  const lang = getLanguageMeta(member.preferred_language);
  const lastSpoken = formatRelativeDays(member.last_contact_at);

  return (
    <article
      className={`rounded-[14px] bg-[var(--cfm-paper)] border transition-colors flex flex-col justify-between ${
        seniorMode
          ? "p-6 border-2 border-[var(--cfm-navy)] shadow-[var(--shadow-card)]"
          : "p-5 border-[var(--cfm-border)] shadow-[var(--shadow-card)]"
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <FamilyAvatar style={member.avatar_style} size={seniorMode ? 76 : 60} />
            <div>
              <h3
                className={`font-display font-bold text-[var(--cfm-navy)] ${
                  seniorMode ? "text-2xl" : "text-lg"
                }`}
              >
                {member.name}
              </h3>
              <p
                className={`text-[var(--cfm-navy-muted)] font-medium ${
                  seniorMode ? "text-lg" : "text-sm"
                }`}
              >
                {member.relationship}
              </p>
              {member.location && (
                <p className="inline-flex items-center gap-1 text-xs text-[var(--cfm-navy-muted)] mt-0.5">
                  <MapPin className="w-3 h-3 text-[var(--cfm-coral)]" />
                  {member.location}
                </p>
              )}
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full font-mono-label font-medium bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)] ${
              seniorMode ? "px-3.5 py-1 text-base" : "px-2.5 py-0.5 text-xs"
            }`}
          >
            {lang.name}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-[var(--cfm-navy-muted)]">
          <span>Last call</span>
          <div className="flex items-center gap-2">
            <span className="font-mono-label font-medium text-[var(--color-ink)]">{lastSpoken}</span>
            {member.checkin_due ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral-ink)]">
                Check-in due
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--cfm-sage-soft)] text-[var(--cfm-sage-ink)]">
                Every {member.check_in_frequency_days}d
              </span>
            )}
          </div>
        </div>

        {!seniorMode && member.interests.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {member.interests.slice(0, 3).map((interest) => (
              <span
                key={interest}
                className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--cfm-sand)] text-[var(--cfm-navy)]"
              >
                {interest}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <Link
          href={`/call/${member.id}`}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] hover:bg-[var(--color-accent-deep)] text-[var(--color-accent-ink)] font-semibold shadow-[0_0_0_1px_var(--color-accent-deep),0_3px_0_var(--color-accent-deep)] transition-colors ${
            seniorMode ? "py-4 px-6 text-xl" : "py-2.5 px-4 text-sm"
          }`}
        >
          <Phone className={seniorMode ? "w-6 h-6" : "w-4 h-4"} />
          Call Now
        </Link>

        {seniorMode ? (
          <button
            type="button"
            onClick={() =>
              speakWithBrowser(`${member.name}, ${member.relationship}`, "en-IN")
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-[12px] border-2 border-[var(--cfm-navy)] bg-white text-[var(--cfm-navy)] font-bold py-3 px-4 text-base cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
            Read Aloud
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/family/${member.id}/edit`}
              className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] text-[var(--cfm-navy)] text-xs font-semibold py-2 px-3"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </Link>
            <Link
              href={`/reminders?member=${member.id}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] text-[var(--cfm-navy)] text-xs font-semibold py-2 px-3"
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
