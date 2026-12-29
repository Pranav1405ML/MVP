"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Heart } from "lucide-react";
import { useApp } from "@/components/AppContext";

export default function WelcomePage() {
  const { user } = useApp();

  return (
    <div className="w-full max-w-5xl mx-auto animate-warm-fade-up">
      <section className="rounded-[36px] overflow-hidden shadow-[var(--shadow-lift)] grid grid-cols-1 md:grid-cols-12 bg-[var(--fm-coral)]">
        <div className="md:col-span-7 p-8 sm:p-12 lg:p-14 flex flex-col justify-center space-y-6 text-[#FFFBF4]">
          <span className="inline-flex w-fit items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold bg-[var(--fm-sun)] text-[var(--fm-sun-ink)]">
            <Heart className="w-3.5 h-3.5 fill-[var(--fm-sun-ink)]" />
            Famili • Digital Home
          </span>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.06]">
            Your people, your happy place.
          </h1>
          <p className="text-base sm:text-lg text-[#FFFBF4]/92 max-w-lg">
            Real-time multilingual voice calls, heartfelt voice postcards, gentle reminders, and a vibrant shared family scrapbook.
          </p>

          <div>
            <Link
              href={user ? "/" : "/login"}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[#FFF8ED] font-bold px-8 py-4 text-base shadow-[var(--shadow-forest)]"
            >
              {user ? "Enter Your Home" : "Sign In or Create Account"}
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>

        <div className="md:col-span-5 relative min-h-[320px] bg-[var(--fm-peach)]">
          <img
            src="/images/hero-family.jpg"
            alt="Multigenerational family connected warmly across homes"
            className="w-full h-full object-cover"
          />
        </div>
      </section>
    </div>
  );
}
