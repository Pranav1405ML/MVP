"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HeartHandshake, Lock, Mail, Phone, User } from "lucide-react";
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

  return (
    <div className="max-w-md mx-auto py-6 sm:py-12">
      <div className="rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-[12px] bg-[var(--cfm-coral)] text-white flex items-center justify-center">
            <HeartHandshake className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            {tab === "login" ? "Welcome back" : "Create account"}
          </h1>
          <p className="text-sm text-[var(--cfm-navy-muted)]">
            {tab === "login"
              ? "Sign in with your email and phone number"
              : "Use your email and phone number to get started"}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-[var(--cfm-cream)] border border-[var(--cfm-border)]">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError(null);
            }}
            className={`py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
              tab === "login"
                ? "bg-white text-[var(--cfm-navy)] shadow-xs"
                : "text-[var(--cfm-navy-muted)]"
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
            className={`py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
              tab === "register"
                ? "bg-white text-[var(--cfm-navy)] shadow-xs"
                : "text-[var(--cfm-navy-muted)]"
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="rounded-[12px] bg-[var(--cfm-coral-soft)] border border-[var(--cfm-coral-border)] text-[var(--cfm-coral-ink)] px-4 py-3 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === "register" && (
            <div>
              <label className="block text-xs font-bold mb-1.5" htmlFor="auth-name">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--cfm-navy-muted)] absolute left-3.5 top-3" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1.5" htmlFor="auth-email">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--cfm-navy-muted)] absolute left-3.5 top-3" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" htmlFor="auth-phone">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[var(--cfm-navy-muted)] absolute left-3.5 top-3" />
              <input
                id="auth-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" htmlFor="auth-pass">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--cfm-navy-muted)] absolute left-3.5 top-3" />
              <input
                id="auth-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === "register" ? "At least 6 characters" : "Your password"}
                className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
              />
            </div>
          </div>

          {tab === "register" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1.5" htmlFor="auth-city">
                  City
                </label>
                <input
                  id="auth-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" htmlFor="auth-lang">
                  Language
                </label>
                <select
                  id="auth-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full rounded-[10px] border border-[var(--cfm-border)] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--cfm-coral)]"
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
            className="w-full py-3 rounded-[12px] bg-[var(--cfm-coral)] hover:bg-[var(--cfm-coral-hover)] text-white font-bold text-sm sm:text-base shadow-sm cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? "Please wait..."
              : tab === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto h-96 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      }
    >
      <LoginInner />
    </Suspense>
  );
}
