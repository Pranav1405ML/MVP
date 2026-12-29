"use client";

import React from "react";

/**
 * Cozy editorial illustration for the Home dashboard hero —
 * two homes connected by a warm voice bridge across distance.
 */
export function DigitalHomeHeroIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-full max-w-[340px] h-auto ${className}`}
      aria-hidden="true"
    >
      {/* Warm background sun & soft clouds */}
      <circle cx="180" cy="112" r="94" fill="#FFF4D6" fillOpacity="0.85" />
      <circle cx="180" cy="112" r="68" fill="#FDE9E2" fillOpacity="0.72" />
      <circle cx="62" cy="54" r="20" fill="#FDECF2" />
      <circle cx="302" cy="58" r="16" fill="#E8F3FC" />
      <circle cx="292" cy="176" r="14" fill="#E3F5EC" />
      <circle cx="68" cy="168" r="12" fill="#F2ECFB" />

      {/* Gentle hill base */}
      <path
        d="M28 182C96 154 264 154 332 182"
        stroke="#EADCD0"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <ellipse cx="180" cy="188" rx="142" ry="12" fill="#F2E4D3" fillOpacity="0.65" />

      {/* Dotted sound-wave bridge */}
      <path
        d="M108 102C146 52 214 52 252 102"
        stroke="#F06A4D"
        strokeWidth="3"
        strokeDasharray="6 7"
        strokeLinecap="round"
      />

      {/* Floating voice pill in the center */}
      <g transform="translate(142, 46)">
        <rect
          width="76"
          height="36"
          rx="18"
          fill="#2A2421"
        />
        <rect x="20" y="14" width="4" height="8" rx="2" fill="#F6B93B" />
        <rect x="28" y="9" width="4" height="18" rx="2" fill="#F06A4D" />
        <rect x="36" y="6" width="4" height="24" rx="2" fill="#FFFBF6" />
        <rect x="44" y="10" width="4" height="16" rx="2" fill="#2E8B63" />
        <rect x="52" y="13" width="4" height="10" rx="2" fill="#E5789D" />
      </g>

      {/* Left home card */}
      <g transform="translate(46, 94)">
        <rect
          width="96"
          height="92"
          rx="22"
          fill="#FFFBF6"
          stroke="#F6C2B2"
          strokeWidth="2"
        />
        {/* Cozy roof */}
        <path
          d="M18 36L48 16L78 36"
          stroke="#F06A4D"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Warm smiling person */}
        <circle cx="48" cy="48" r="16" fill="#2A2421" />
        <circle cx="48" cy="50" r="12" fill="#ECC0A4" />
        <circle cx="44" cy="48.5" r="1.5" fill="#2A2421" />
        <circle cx="52" cy="48.5" r="1.5" fill="#2A2421" />
        <path
          d="M44 54.5C46 56.6 50 56.6 52 54.5"
          stroke="#7A3628"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="22" y="69" width="52" height="14" rx="7" fill="#FDE9E2" />
        <circle cx="34" cy="76" r="3" fill="#F06A4D" />
        <rect x="41" y="74.5" width="24" height="3" rx="1.5" fill="#8E2A14" fillOpacity="0.6" />
      </g>

      {/* Right home card */}
      <g transform="translate(218, 94)">
        <rect
          width="96"
          height="92"
          rx="22"
          fill="#FFFBF6"
          stroke="#B3DFC9"
          strokeWidth="2"
        />
        {/* Cozy roof */}
        <path
          d="M18 36L48 16L78 36"
          stroke="#2E8B63"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Warm elder / grandparent */}
        <circle cx="48" cy="48" r="16" fill="#D5DCE4" />
        <circle cx="48" cy="50" r="12" fill="#E6B497" />
        <circle cx="48" cy="44" r="1.3" fill="#C44225" />
        <circle cx="44" cy="48.5" r="1.5" fill="#2A2421" />
        <circle cx="52" cy="48.5" r="1.5" fill="#2A2421" />
        <circle cx="44" cy="48.5" r="3.4" stroke="#2A2421" strokeWidth="1.1" fill="none" opacity="0.65" />
        <circle cx="52" cy="48.5" r="3.4" stroke="#2A2421" strokeWidth="1.1" fill="none" opacity="0.65" />
        <path
          d="M44 54.5C46 56.6 50 56.6 52 54.5"
          stroke="#7A3628"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="22" y="69" width="52" height="14" rx="7" fill="#E3F5EC" />
        <circle cx="34" cy="76" r="3" fill="#2E8B63" />
        <rect x="41" y="74.5" width="24" height="3" rx="1.5" fill="#1A5C3F" fillOpacity="0.6" />
      </g>

      {/* Tiny warm heart floating between */}
      <path
        d="M180 132C180 132 169 124.5 169 117.8C169 114.3 171.7 111.8 175 111.8C177.2 111.8 179 113 180 114.6C181 113 182.8 111.8 185 111.8C188.3 111.8 191 114.3 191 117.8C191 124.5 180 132 180 132Z"
        fill="#E5789D"
      />
      {/* Leafy sprig accents */}
      <ellipse cx="32" cy="142" rx="7" ry="12" transform="rotate(-28 32 142)" fill="#2E8B63" fillOpacity="0.24" />
      <ellipse cx="326" cy="138" rx="7" ry="12" transform="rotate(26 326 138)" fill="#F6B93B" fillOpacity="0.34" />
    </svg>
  );
}

/**
 * Sweet empty-state illustration for Family Circle.
 */
export function EmptyFamilyIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-48 h-auto mx-auto ${className}`}
      aria-hidden="true"
    >
      <circle cx="110" cy="72" r="56" fill="#FFF4D6" fillOpacity="0.8" />
      <circle cx="62" cy="42" r="14" fill="#FDE9E2" />
      <circle cx="164" cy="48" r="12" fill="#E3F5EC" />
      {/* Warm arch / doorway */}
      <path
        d="M66 116V70C66 45.7 85.7 26 110 26C134.3 26 154 45.7 154 70V116H66Z"
        fill="#FFFBF6"
        stroke="#F6C2B2"
        strokeWidth="2.5"
      />
      {/* Soft silhouettes of family welcome */}
      <circle cx="94" cy="68" r="11" fill="#FDE9E2" />
      <path d="M77 104C77 92 84.5 85 94 85C103.5 85 111 92 111 104" fill="#F06A4D" fillOpacity="0.8" />
      <circle cx="126" cy="74" r="9.5" fill="#E3F5EC" />
      <path d="M112 104C112 94 118.2 88 126 88C133.8 88 140 94 140 104" fill="#2E8B63" fillOpacity="0.75" />
      {/* Little golden heart */}
      <path
        d="M110 56C110 56 102.5 51 102.5 46.5C102.5 44.2 104.3 42.5 106.5 42.5C108 42.5 109.3 43.3 110 44.4C110.7 43.3 112 42.5 113.5 42.5C115.7 42.5 117.5 44.2 117.5 46.5C117.5 51 110 56 110 56Z"
        fill="#E5789D"
      />
      <rect x="44" y="114" width="132" height="6" rx="3" fill="#EADCD0" />
    </svg>
  );
}

/**
 * Cozy scrapbook illustration for empty Memories state.
 */
export function EmptyMemoriesIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-48 h-auto mx-auto ${className}`}
      aria-hidden="true"
    >
      <circle cx="110" cy="72" r="56" fill="#F2ECFB" fillOpacity="0.85" />
      {/* Back polaroid */}
      <g transform="translate(52, 28) rotate(-11)">
        <rect width="68" height="80" rx="10" fill="#FFFBF6" stroke="#EADCD0" strokeWidth="2" />
        <rect x="7" y="7" width="54" height="50" rx="6" fill="#FFF4D6" />
        <circle cx="24" cy="24" r="6" fill="#F6B93B" />
        <path d="M10 52L26 36L40 48L48 40L58 52V57H10V52Z" fill="#2E8B63" fillOpacity="0.55" />
      </g>
      {/* Front polaroid */}
      <g transform="translate(96, 30) rotate(8)">
        <rect width="74" height="86" rx="12" fill="#FFFBF6" stroke="#F6C2B2" strokeWidth="2" />
        <rect x="8" y="8" width="58" height="54" rx="7" fill="#FDE9E2" />
        <path
          d="M37 46C37 46 23 36.5 23 28.5C23 24.4 26.2 21.5 30 21.5C32.8 21.5 35.3 23.1 37 25.4C38.7 23.1 41.2 21.5 44 21.5C47.8 21.5 51 24.4 51 28.5C51 36.5 37 46 37 46Z"
          fill="#F06A4D"
        />
        <rect x="18" y="70" width="38" height="4" rx="2" fill="#DECABB" />
      </g>
      {/* Sparkle stars */}
      <circle cx="48" cy="40" r="4" fill="#F6B93B" />
      <circle cx="182" cy="96" r="5" fill="#4B9CE2" fillOpacity="0.5" />
    </svg>
  );
}

/**
 * Animated audio waveform bars for live calls & voice playback.
 * Automatically respects prefers-reduced-motion via globals.css.
 */
export function AudioWaveform({
  active = false,
  tone = "coral",
  bars = 7,
  height = 24,
  className = "",
}: {
  active?: boolean;
  tone?: "coral" | "leaf" | "sun" | "ink";
  bars?: number;
  height?: number;
  className?: string;
}) {
  const colorClass =
    tone === "leaf"
      ? "bg-[var(--fm-leaf)]"
      : tone === "sun"
      ? "bg-[var(--fm-sun)]"
      : tone === "ink"
      ? "bg-[var(--fm-ink)]"
      : "bg-[var(--fm-coral)]";

  return (
    <div
      className={`inline-flex items-center justify-center gap-1 ${className}`}
      style={{ height }}
      aria-hidden="true"
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const delay = (idx % 4) * 140;
        const duration = 880 + (idx % 3) * 160;
        const baseScale = idx % 2 === 0 ? 0.55 : 0.35;
        return (
          <span
            key={idx}
            className={`w-1 rounded-full ${colorClass} ${
              active ? "wave-bar opacity-95" : "opacity-40"
            }`}
            style={{
              height: "100%",
              transform: active ? undefined : `scaleY(${baseScale})`,
              animationDelay: active ? `${delay}ms` : undefined,
              animationDuration: active ? `${duration}ms` : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
