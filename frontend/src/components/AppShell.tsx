"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookHeart,
  Eye,
  HeartHandshake,
  Home,
  LogOut,
  Settings,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useApp } from "./AppContext";
import { IncomingCallBanner } from "./IncomingCallBanner";

const NAV_ITEMS = [
  { href: "/", label: "Family", icon: Home },
  { href: "/reminders", label: "Reminders", icon: Bell },
  { href: "/assistant", label: "Assistant", icon: Sparkles },
  { href: "/memories", label: "Memories", icon: BookHeart },
  { href: "/settings", label: "Settings", icon: Settings },
];

const PUBLIC_PATHS = ["/login", "/welcome"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, backendError, logout, updateSettings } = useApp();
  const senior = Boolean(user?.senior_mode);
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (!loading && !user && !isPublic) {
      const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [loading, user, isPublic, pathname, router]);

  const toggleSeniorMode = () => {
    updateSettings({
      senior_mode: !senior,
      high_contrast: !senior ? true : Boolean(user?.high_contrast),
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cfm-cream)] text-[var(--cfm-navy)]">
      {/* Clean Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--cfm-border)] bg-[var(--cfm-paper)]/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-2xl bg-[var(--cfm-coral)] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg sm:text-xl tracking-tight">
              Famili
            </span>
          </Link>

          {user && !senior && (
            <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[var(--cfm-coral-soft)] text-[var(--cfm-coral)]"
                        : "text-[var(--cfm-navy-muted)] hover:bg-[var(--cfm-sand)] hover:text-[var(--cfm-navy)]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          {user && senior && (
            <nav className="hidden md:flex items-center gap-2" aria-label="Senior navigation">
              <Link
                href="/"
                className={`px-5 py-2.5 rounded-2xl text-base font-bold border-2 ${
                  pathname === "/"
                    ? "bg-[var(--cfm-navy)] text-white border-[var(--cfm-navy)]"
                    : "bg-white text-[var(--cfm-navy)] border-[var(--cfm-navy)]"
                }`}
              >
                Call Family
              </Link>
              <Link
                href="/reminders"
                className={`px-5 py-2.5 rounded-2xl text-base font-bold border-2 ${
                  pathname.startsWith("/reminders")
                    ? "bg-[var(--cfm-navy)] text-white border-[var(--cfm-navy)]"
                    : "bg-white text-[var(--cfm-navy)] border-[var(--cfm-navy)]"
                }`}
              >
                Reminders
              </Link>
              <Link
                href="/memories"
                className={`px-5 py-2.5 rounded-2xl text-base font-bold border-2 ${
                  pathname.startsWith("/memories")
                    ? "bg-[var(--cfm-navy)] text-white border-[var(--cfm-navy)]"
                    : "bg-white text-[var(--cfm-navy)] border-[var(--cfm-navy)]"
                }`}
              >
                Memories
              </Link>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={toggleSeniorMode}
                  className={`inline-flex items-center gap-1.5 rounded-xl font-bold transition-all cursor-pointer border ${
                    senior
                      ? "px-4 py-2 text-sm bg-[var(--cfm-navy)] text-white border-[var(--cfm-navy)]"
                      : "px-3 py-2 text-xs sm:text-sm bg-[var(--cfm-marigold-soft)] text-[#7C4706] border-[#F4D08E] hover:bg-[#FCE8BE]"
                  }`}
                  aria-pressed={senior}
                >
                  <Eye className="w-4 h-4" />
                  <span>{senior ? "Senior: ON" : "Senior Mode"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push("/login");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-[var(--cfm-border)] bg-white hover:bg-[var(--cfm-sand)] cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="px-4 py-2 rounded-xl bg-[var(--cfm-coral)] text-white text-sm font-bold"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        {backendError && (
          <div className="bg-[#FDE8E2] border-t border-[#F3B8A8] text-[#8F2815] text-xs py-2 px-4 text-center font-medium">
            {backendError}
          </div>
        )}
      </header>

      {/* Main Content */}
      <IncomingCallBanner />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-10">
        {loading && !isPublic ? (
          <div className="h-64 rounded-3xl bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
        ) : !user && !isPublic ? null : (
          children
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {user && (
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--cfm-border)] bg-[var(--cfm-paper)]/98 backdrop-blur px-2 py-1.5 flex items-center justify-around"
          aria-label="Mobile navigation"
        >
          {(senior
            ? [
                { href: "/", label: "Call", icon: Home },
                { href: "/reminders", label: "Reminders", icon: Bell },
                { href: "/memories", label: "Memories", icon: BookHeart },
                { href: "/settings", label: "Settings", icon: Settings },
              ]
            : [
                ...NAV_ITEMS.slice(0, 4),
                { href: "/family/new", label: "Add", icon: UserPlus },
              ]
          ).map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl font-semibold ${
                  senior ? "text-sm" : "text-[11px]"
                } ${
                  active
                    ? "text-[var(--cfm-coral)] bg-[var(--cfm-coral-soft)]"
                    : "text-[var(--cfm-navy-muted)]"
                }`}
              >
                <Icon className={senior ? "w-6 h-6" : "w-5 h-5"} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
