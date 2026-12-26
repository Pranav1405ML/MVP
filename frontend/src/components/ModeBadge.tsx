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
        className={`inline-flex items-center gap-1.5 rounded-full bg-[#E4F3EE] text-[#1D5E4C] border border-[#B5DFD2] font-semibold ${
          compact ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-xs"
        }`}
      >
        <Radio className="w-3.5 h-3.5" />
        {label || "Live Sarvam AI"}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-[#FEF2DC] text-[#8F530B] border border-[#F5D69E] font-semibold ${
        compact ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-xs"
      }`}
    >
      <Sparkles className="w-3.5 h-3.5" />
      {label || "Demo Mode (Simulated)"}
    </span>
  );
}
