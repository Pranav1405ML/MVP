"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookHeart,
  Eye,
  Gamepad2,
  Heart,
  Home,
  LogOut,
  Settings,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useApp } from "./AppContext";
import { IncomingCallBanner } from "./IncomingCallBanner";
import { IncomingGameBanner } from "./IncomingGameBanner";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Home",
    icon: Home,
    activeBg: "bg-[var(--fm-coral)] text-[#FFFBF4] shadow-[var(--shadow-coral)]",
    dot: "bg-[var(--fm-coral)]",
  },
  {
    href: "/memories",
    label: "Scrapbook",
    icon: BookHeart,
    activeBg: "bg-[var(--fm-lavender-deep)] text-[#FFFBF4] shadow-md",
    dot: "bg-[var(--fm-lavender-deep)]",
  },
  {
    href: "/reminders",
    label: "Planner",
    icon: Bell,
    activeBg: "bg-[var(--fm-sun)] text-[var(--fm-sun-ink)] shadow-md",
    dot: "bg-[var(--fm-sun)]",
  },
  {
    href: "/assistant",
    label: "Assistant",
    icon: Sparkles,
    activeBg: "bg-[var(--fm-pink-deep)] text-[#FFFBF4] shadow-md",
    dot: "bg-[var(--fm-pink-deep)]",
  },
  {
    href: "/games",
    label: "Games",
    icon: Gamepad2,
    activeBg: "bg-[var(--fm-lavender-deep)] text-[#FFFBF4] shadow-md",
    dot: "bg-[var(--fm-lavender-deep)]",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    activeBg: "bg-[var(--fm-forest)] text-[#FFF8ED] shadow-[var(--shadow-forest)]",
    dot: "bg-[var(--fm-forest)]",
  },
];

const PUBLIC_PATHS = ["/login", "/welcome"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, backendError, logout, updateSettings } = useApp();
  const senior = Boolean(user?.senior_mode);
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const isCallScreen = pathname.startsWith("/call/");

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

  // Public auth/welcome screens get full-bleed warm canvas without sidebar clutter
  if (isPublic) {
    return (
      <div className="min-h-screen bg-[var(--fm-cream)] text-[var(--fm-ink)] flex flex-col">
        {backendError && (
          <div className="bg-[var(--fm-peach)] border-b border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] text-xs py-2 px-4 text-center font-semibold">
            {backendError}
          </div>
        )}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center justify-center">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[var(--fm-cream)] text-[var(--fm-ink)]">
      {/* Warm Tinted Desktop Sidebar */}
      {user && !isCallScreen && (
        <aside className="hidden md:flex md:flex-col md:w-[248px] lg:w-[264px] shrink-0 sticky top-0 h-screen bg-[var(--fm-peach)]/75 border-r-2 border-[var(--fm-border)] px-5 py-7 justify-between">
          <div className="space-y-8">
            {/* Brand Identity */}
            <Link href="/" className="flex items-center gap-3 px-2 group">
              <div className="w-11 h-11 rounded-[16px] bg-[var(--fm-forest)] text-[var(--fm-sun)] flex items-center justify-center shadow-[var(--shadow-forest)] group-hover:rotate-[-4deg] transition-transform">
                <Heart className="w-6 h-6 fill-[var(--fm-sun)]" />
              </div>
              <div className="flex flex-col leading-none">
                <span className="font-display font-extrabold text-[26px] tracking-tight text-[var(--fm-ink)]">
                  Famili
                </span>
                <span className="text-[11px] font-bold text-[var(--fm-forest)] tracking-wide mt-0.5">
                  your happy place
                </span>
              </div>
            </Link>

            {/* Primary Navigation */}
            <nav
              className="space-y-1.5"
              aria-label={senior ? "Senior navigation" : "Main navigation"}
            >
              {(senior
                ? [NAV_ITEMS[0], NAV_ITEMS[2], NAV_ITEMS[1], NAV_ITEMS[3], NAV_ITEMS[4]]
                : NAV_ITEMS
              ).map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-[18px] font-bold transition-all ${
                      senior ? "text-base" : "text-sm"
                    } ${
                      active
                        ? item.activeBg
                        : "text-[var(--fm-ink-2)] hover:bg-[var(--fm-cream)]/80 hover:text-[var(--fm-ink)]"
                    }`}
                  >
                    <Icon className={senior ? "w-5 h-5" : "w-5 h-5"} />
                    <span>{senior && item.href === "/" ? "Call Family" : item.label}</span>
                  </Link>
                );
              })}

              {!senior && (
                <div className="pt-4">
                  <Link
                    href="/family/new"
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[var(--fm-forest)] hover:bg-[var(--fm-forest-hover)] text-[var(--fm-cream)] text-sm font-bold shadow-[var(--shadow-forest)]"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Loved One
                  </Link>
                </div>
              )}
            </nav>
          </div>

          {/* Bottom User & Senior Mode Area */}
          <div className="space-y-3 pt-4 border-t border-[var(--fm-border-strong)]/60">
            <button
              type="button"
              onClick={toggleSeniorMode}
              className={`w-full flex items-center justify-center gap-2 rounded-full font-bold transition-all cursor-pointer border-2 ${
                senior
                  ? "px-4 py-3 text-sm bg-[var(--fm-ink)] text-[var(--fm-sun)] border-[var(--fm-ink)]"
                  : "px-4 py-2.5 text-xs bg-[var(--fm-sun)] text-[var(--fm-sun-ink)] border-[var(--fm-sun)] hover:bg-[var(--fm-sun-hover)]"
              }`}
              aria-pressed={senior}
            >
              <Eye className="w-4 h-4" />
              <span>{senior ? "Senior Mode: ON" : "Senior Mode"}</span>
            </button>

            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[16px] bg-[var(--fm-cream)]/75">
              <div className="min-w-0">
                <div className="font-bold text-xs text-[var(--fm-ink)] truncate">
                  {user.name}
                </div>
                {user.city && (
                  <div className="text-[11px] text-[var(--fm-muted)] truncate">
                    {user.city}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push("/login");
                }}
                className="p-2 rounded-full hover:bg-[var(--fm-peach)] text-[var(--fm-ink-2)] cursor-pointer shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Right Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top Bar (hidden on desktop except inside calls) */}
        {!isCallScreen && (
          <header className="md:hidden sticky top-0 z-30 border-b border-[var(--fm-border)] bg-[var(--fm-peach)]/95 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[12px] bg-[var(--fm-forest)] text-[var(--fm-sun)] flex items-center justify-center">
                <Heart className="w-5 h-5 fill-[var(--fm-sun)]" />
              </div>
              <span className="font-display font-extrabold text-xl text-[var(--fm-ink)]">
                Famili
              </span>
            </Link>

            {user && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSeniorMode}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    senior
                      ? "bg-[var(--fm-ink)] text-[var(--fm-sun)]"
                      : "bg-[var(--fm-sun)] text-[var(--fm-sun-ink)]"
                  }`}
                  aria-pressed={senior}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{senior ? "ON" : "Senior"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push("/login");
                  }}
                  className="p-2 rounded-full bg-[var(--fm-cream)] text-[var(--fm-ink-2)] cursor-pointer"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </header>
        )}

        {backendError && (
          <div className="bg-[var(--fm-peach)] border-b border-[var(--fm-coral-border)] text-[var(--fm-coral-ink)] text-xs py-2 px-4 text-center font-semibold">
            {backendError}
          </div>
        )}

        <IncomingCallBanner />
        <IncomingGameBanner />

        <main
          className={
            isCallScreen
              ? "flex-1 w-full"
              : "flex-1 w-full max-w-6xl mx-auto px-4 sm:px-7 lg:px-10 py-6 sm:py-8 pb-28 md:pb-12"
          }
        >
          {loading ? (
            <div className="h-80 rounded-[28px] bg-[var(--fm-peach)]/50 animate-pulse" />
          ) : !user ? null : (
            children
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        {user && !isCallScreen && (
          <nav
            className="md:hidden fixed bottom-3 inset-x-3 z-30 rounded-[24px] border-2 border-[var(--fm-border)] bg-[var(--fm-cream-2)]/96 backdrop-blur-lg px-2 py-2 flex items-center justify-around shadow-[var(--shadow-lift)]"
            aria-label="Mobile navigation"
          >
            {(senior
              ? [
                  { href: "/", label: "Call", icon: Home },
                  { href: "/reminders", label: "Planner", icon: Bell },
                  { href: "/memories", label: "Album", icon: BookHeart },
                  { href: "/assistant", label: "Assistant", icon: Sparkles },
                  { href: "/settings", label: "Settings", icon: Settings },
                ]
              : [
                  { href: "/", label: "Home", icon: Home },
                  { href: "/memories", label: "Album", icon: BookHeart },
                  { href: "/reminders", label: "Planner", icon: Bell },
                  { href: "/assistant", label: "Assistant", icon: Sparkles },
                  { href: "/games", label: "Games", icon: Gamepad2 },
                ]
            ).map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-[16px] font-bold transition-all ${
                    senior ? "text-xs" : "text-[11px]"
                  } ${
                    active
                      ? "bg-[var(--fm-coral)] text-[#FFFBF4] shadow-sm"
                      : "text-[var(--fm-ink-2)]"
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
    </div>
  );
}
