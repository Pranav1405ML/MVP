"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Heart, Lock, Mail, Phone, User } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { LANGUAGES } from "@/lib/languages";
import { LanguageCode } from "@/lib/types";

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { login, register } = useApp();

  const [tab, setTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === "login") {
        await login({
          email: email.trim(),
          phone: phone.trim(),
          password,
        });
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          city: city.trim(),
          preferred_language: language,
        });
      }
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-[16px] border-2 border-[var(--fm-border)] bg-[#FFF8ED] pl-10 pr-4 py-3 text-sm font-medium focus:outline-none focus:border-[var(--fm-forest)] focus:bg-white";

  return (
    <div className="w-full max-w-5xl mx-auto animate-warm-fade-up">
      <div className="rounded-[36px] overflow-hidden shadow-[var(--shadow-lift)] border-2 border-[var(--fm-border)] grid grid-cols-1 md:grid-cols-12 bg-[var(--fm-peach)]">
        {/* Photographic editorial side */}
        <div className="hidden md:block md:col-span-6 relative min-h-[580px] bg-[var(--fm-forest)]">
          <img
            src="/images/auth-welcome.jpg"
            alt="Family laughing together over warm tea"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E3829]/88 via-[#1E3829]/20 to-transparent" />
          <div className="absolute top-6 left-6 inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#FFF8ED]/92 backdrop-blur-sm shadow-sm">
            <div className="w-7 h-7 rounded-full bg-[var(--fm-forest)] text-[var(--fm-sun)] flex items-center justify-center">
              <Heart className="w-4 h-4 fill-[var(--fm-sun)]" />
            </div>
            <span className="font-display font-extrabold text-lg text-[var(--fm-ink)]">
              Famili
            </span>
          </div>
          <div className="absolute bottom-8 left-8 right-8 text-[#FFF8ED] space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-[var(--fm-sun)] text-[var(--fm-sun-ink)] text-xs font-extrabold">
              Warm, voice-first, multilingual
            </span>
            <h2 className="font-display text-3xl lg:text-4xl font-extrabold leading-[1.12]">
              Your people, your happy place.
            </h2>
            <p className="text-sm text-[#FFF8ED]/90 max-w-sm">
              Distance feels smaller when you can speak in your heart&apos;s language and hear each other right away.
            </p>
          </div>
        </div>

        {/* Auth form on warm peach surface */}
        <div className="md:col-span-6 p-7 sm:p-10 bg-[var(--fm-peach)] flex flex-col justify-center space-y-6">
          <div className="space-y-1.5 text-center md:text-left">
            <div className="md:hidden w-12 h-12 mx-auto rounded-[16px] bg-[var(--fm-forest)] text-[var(--fm-sun)] flex items-center justify-center shadow-[var(--shadow-forest)] mb-3">
              <Heart className="w-6 h-6 fill-[var(--fm-sun)]" />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fm-ink)]">
              {tab === "login" ? "Welcome back" : "Come on in"}
            </h1>
            <p className="text-sm font-medium text-[var(--fm-ink-2)]">
              {tab === "login"
                ? "Sign in with your email and phone number"
                : "Create your family space in a moment"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-full bg-[#FFF8ED]/75 border border-[var(--fm-border-strong)]/40">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError(null);
              }}
              className={`py-2.5 rounded-full text-sm font-bold cursor-pointer transition-all ${
                tab === "login"
                  ? "bg-[var(--fm-forest)] text-[#FFF8ED] shadow-sm"
                  : "text-[var(--fm-ink-2)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError(null);
              }}
              className={`py-2.5 rounded-full text-sm font-bold cursor-pointer transition-all ${
                tab === "register"
                  ? "bg-[var(--fm-forest)] text-[#FFF8ED] shadow-sm"
                  : "text-[var(--fm-ink-2)]"
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="rounded-[16px] bg-[#FFF8ED] border-2 border-[var(--fm-coral-deep)] text-[var(--fm-coral-ink)] px-4 py-3 text-sm font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === "register" && (
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-name">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--fm-muted)] absolute left-3.5 top-3.5" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-email">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--fm-muted)] absolute left-3.5 top-3.5" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-phone">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[var(--fm-muted)] absolute left-3.5 top-3.5" />
                <input
                  id="auth-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-pass">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--fm-muted)] absolute left-3.5 top-3.5" />
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === "register" ? "At least 6 characters" : "Your password"}
                  className={inputClass}
                />
              </div>
            </div>

            {tab === "register" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-city">
                    City
                  </label>
                  <input
                    id="auth-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-[16px] border-2 border-[var(--fm-border)] bg-[#FFF8ED] px-4 py-3 text-sm font-medium focus:outline-none focus:border-[var(--fm-forest)] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider mb-1.5 text-[var(--fm-ink-2)]" htmlFor="auth-lang">
                    Language
                  </label>
                  <select
                    id="auth-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="w-full rounded-[16px] border-2 border-[var(--fm-border)] bg-[#FFF8ED] px-3.5 py-3 text-sm font-medium focus:outline-none focus:border-[var(--fm-forest)] focus:bg-white"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-full home-btn-coral font-bold text-base cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? "Please wait..."
                : tab === "login"
                ? "Enter Your Home"
                : "Create Family Home"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-5xl mx-auto h-96 rounded-[36px] bg-[var(--fm-peach)]/60 animate-pulse" />
      }
    >
      <LoginInner />
    </Suspense>
  );
}
