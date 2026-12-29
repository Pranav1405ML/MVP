"use client";

import React from "react";

const PALETTES: Record<
  string,
  { bg: string; accent: string; skin: string; hair: string; outfit: string; softBg: string }
> = {
  "warm-mom": {
    bg: "#FDE9E2",
    softBg: "#FFF4F0",
    accent: "#F06A4D",
    skin: "#E9B596",
    hair: "#2E2522",
    outfit: "#F06A4D",
  },
  "warm-dad": {
    bg: "#FFF4D6",
    softBg: "#FFFAEA",
    accent: "#F6B93B",
    skin: "#DFAA89",
    hair: "#3E3835",
    outfit: "#4B9CE2",
  },
  "warm-grandma": {
    bg: "#E3F5EC",
    softBg: "#F1FBF6",
    accent: "#2E8B63",
    skin: "#E6B497",
    hair: "#CBD5E1",
    outfit: "#2E8B63",
  },
  "warm-sister": {
    bg: "#FDECF2",
    softBg: "#FFF5F8",
    accent: "#E5789D",
    skin: "#ECC0A4",
    hair: "#29202B",
    outfit: "#E5789D",
  },
  "warm-uncle": {
    bg: "#E8F3FC",
    softBg: "#F4F9FE",
    accent: "#4B9CE2",
    skin: "#D99F7C",
    hair: "#3B4048",
    outfit: "#3A6FA5",
  },
  "warm-friend": {
    bg: "#F2ECFB",
    softBg: "#F9F6FE",
    accent: "#8A6FD1",
    skin: "#E6B392",
    hair: "#2E243C",
    outfit: "#8A6FD1",
  },
};

export function getAvatarPalette(style?: string) {
  return PALETTES[style ?? "warm-mom"] ?? PALETTES["warm-mom"];
}

export const AVATAR_OPTIONS = [
  { id: "warm-mom", label: "Mother / Aunt" },
  { id: "warm-dad", label: "Father / Elder" },
  { id: "warm-grandma", label: "Grandparent" },
  { id: "warm-sister", label: "Sister / Youth" },
  { id: "warm-uncle", label: "Uncle / Mentor" },
  { id: "warm-friend", label: "Close Friend" },
];

export function FamilyAvatar({
  style = "warm-mom",
  size = 64,
  className = "",
}: {
  style?: string;
  size?: number;
  className?: string;
}) {
  const p = getAvatarPalette(style);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 rounded-[20px] ring-2 ring-white/80 shadow-xs ${className}`}
      aria-hidden="true"
    >
      <rect width="80" height="80" rx="22" fill={p.bg} />
      <circle cx="66" cy="14" r="9" fill={p.accent} fillOpacity="0.18" />
      <circle cx="12" cy="68" r="11" fill={p.accent} fillOpacity="0.12" />
      {/* Shoulders */}
      <path d="M15 76C15 58 26 49 40 49C54 49 65 58 65 76" fill={p.outfit} />
      <path d="M31 50C34 55 46 55 49 50" fill="#FFFBF6" fillOpacity="0.28" />
      {/* Hair back */}
      <circle cx="40" cy="31" r="17.5" fill={p.hair} />
      {/* Face */}
      <circle cx="40" cy="33" r="13.8" fill={p.skin} />
      {/* Warm smile */}
      <path
        d="M34.8 37.6C36.6 39.9 43.4 39.9 45.2 37.6"
        stroke="#6B3228"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Eyes */}
      <circle cx="35" cy="31.5" r="1.65" fill="#2A2421" />
      <circle cx="45" cy="31.5" r="1.65" fill="#2A2421" />
      {/* Rosy cheeks */}
      <circle cx="31" cy="35.2" r="2.4" fill="#F06A4D" fillOpacity="0.3" />
      <circle cx="49" cy="35.2" r="2.4" fill="#F06A4D" fillOpacity="0.3" />
      {/* Bindi for warm-mom / warm-grandma */}
      {(style === "warm-mom" || style === "warm-grandma") && (
        <circle cx="40" cy="27.2" r="1.5" fill="#C44225" />
      )}
      {/* Glasses for warm-dad / warm-grandma */}
      {(style === "warm-dad" || style === "warm-grandma") && (
        <g stroke="#2A2421" strokeWidth="1.4" opacity="0.72">
          <circle cx="35" cy="31.5" r="3.8" fill="none" />
          <circle cx="45" cy="31.5" r="3.8" fill="none" />
          <line x1="38.8" y1="31.5" x2="41.2" y2="31.5" />
        </g>
      )}
    </svg>
  );
}

export function WelcomeFamilyIllustration() {
  return (
    <svg
      viewBox="0 0 360 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full max-w-sm mx-auto"
      aria-hidden="true"
    >
      <rect width="360" height="250" rx="32" fill="#FFFBF6" stroke="#EADCD0" strokeWidth="2" />
      <circle cx="80" cy="58" r="38" fill="#FFF4D6" />
      <circle cx="288" cy="186" r="46" fill="#FDE9E2" />
      <circle cx="290" cy="54" r="22" fill="#E3F5EC" />
      <circle cx="72" cy="196" r="20" fill="#F2ECFB" />

      {/* Connection arc */}
      <path
        d="M110 106C150 54 210 54 250 106"
        stroke="#F06A4D"
        strokeWidth="3"
        strokeDasharray="6 7"
        strokeLinecap="round"
      />
      {/* Sound wave badge */}
      <rect x="142" y="54" width="76" height="36" rx="18" fill="#2A2421" />
      <rect x="162" y="68" width="4" height="8" rx="2" fill="#F6B93B" />
      <rect x="170" y="63" width="4" height="18" rx="2" fill="#F06A4D" />
      <rect x="178" y="60" width="4" height="24" rx="2" fill="#FFFBF6" />
      <rect x="186" y="64" width="4" height="16" rx="2" fill="#2E8B63" />
      <rect x="194" y="67" width="4" height="10" rx="2" fill="#E5789D" />

      {/* Left card: English / Family member */}
      <g transform="translate(36, 98)">
        <rect width="98" height="114" rx="24" fill="#E8F3FC" stroke="#BADAF8" strokeWidth="1.5" />
        <circle cx="49" cy="44" r="21" fill="#2A2421" />
        <circle cx="49" cy="46" r="15.5" fill="#E6B392" />
        <circle cx="44" cy="44" r="1.7" fill="#2A2421" />
        <circle cx="54" cy="44" r="1.7" fill="#2A2421" />
        <path d="M43 51C45.5 53.5 52.5 53.5 55 51" stroke="#6B3228" strokeWidth="2" strokeLinecap="round" />
        <rect x="18" y="78" width="62" height="20" rx="10" fill="#2A2421" />
        <text x="49" y="91" textAnchor="middle" fill="#FFFBF6" fontSize="9.5" fontWeight="700">
          EN • Home
        </text>
      </g>

      {/* Right card: Maa / Hindi */}
      <g transform="translate(226, 98)">
        <rect width="98" height="114" rx="24" fill="#FDE9E2" stroke="#F6C2B2" strokeWidth="1.5" />
        <circle cx="49" cy="44" r="21" fill="#2E2522" />
        <circle cx="49" cy="46" r="15.5" fill="#E9B596" />
        <circle cx="49" cy="39" r="1.5" fill="#C44225" />
        <circle cx="44" cy="44" r="1.7" fill="#2A2421" />
        <circle cx="54" cy="44" r="1.7" fill="#2A2421" />
        <path d="M43 51C45.5 53.5 52.5 53.5 55 51" stroke="#6B3228" strokeWidth="2" strokeLinecap="round" />
        <rect x="18" y="78" width="62" height="20" rx="10" fill="#F06A4D" />
        <text x="49" y="91" textAnchor="middle" fill="#FFFBF6" fontSize="9.5" fontWeight="700">
          हिन्दी • Maa
        </text>
      </g>

      {/* Floating heart */}
      <path
        d="M180 156C180 156 168 148 168 140.5C168 136.8 171 134 174.5 134C176.8 134 178.8 135.2 180 137C181.2 135.2 183.2 134 185.5 134C189 134 192 136.8 192 140.5C192 148 180 156 180 156Z"
        fill="#E5789D"
      />
    </svg>
  );
}
