"use client";

import React from "react";
import { Radio, Sparkles } from "lucide-react";

export function ModeBadge({
  mode,
  label,
  compact = false,
}: {
  mode: "live" | "demo";
  label?: string;
  compact?: boolean;
}) {
  if (mode === "live") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--fm-leaf-soft)] text-[var(--fm-leaf-ink)] border border-[var(--fm-leaf-border)] font-bold ${
          compact ? "px-2.5 py-0.5 text-[11px]" : "px-3.5 py-1 text-xs"
        }`}
      >
        <span className="w-2 h-2 rounded-full bg-[var(--fm-leaf)] animate-gentle-pulse" />
        <Radio className="w-3.5 h-3.5" />
        {label || "Live Sarvam AI"}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--fm-sun-soft)] text-[var(--fm-sun-ink)] border border-[var(--fm-sun-border)] font-bold ${
        compact ? "px-2.5 py-0.5 text-[11px]" : "px-3.5 py-1 text-xs"
      }`}
    >
      <Sparkles className="w-3.5 h-3.5" />
      {label || "Demo Mode"}
    </span>
  );
}
