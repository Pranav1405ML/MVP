"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";
import { WelcomeFamilyIllustration } from "@/components/FamilyAvatar";
import { useApp } from "@/components/AppContext";

export default function WelcomePage() {
  const { user } = useApp();

  return (
    <div className="max-w-4xl mx-auto py-6">
      <section className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 sm:p-10 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        <div className="space-y-5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral)]">
            <HeartHandshake className="w-4 h-4" />
            Call Family More
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
            Speak from the heart, in your family&apos;s language.
          </h1>
          <p className="text-sm text-[var(--cfm-navy-muted)]">
            Real-time multilingual voice calls, gentle reminders, and consent-only memories.
          </p>

          <Link
            href={user ? "/" : "/login"}
            className="inline-flex items-center gap-2 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold px-6 py-3 text-sm sm:text-base"
          >
            {user ? "Open Dashboard" : "Sign In or Create Account"}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <WelcomeFamilyIllustration />
      </section>
    </div>
  );
}
