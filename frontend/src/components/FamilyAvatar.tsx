"use client";

import React from "react";

const PALETTES: Record<
  string,
  { bg: string; accent: string; skin: string; hair: string; outfit: string }
> = {
  "warm-mom": {
    bg: "#FDE8E2",
    accent: "#E85D44",
    skin: "#E9B596",
    hair: "#242A3D",
    outfit: "#E85D44",
  },
  "warm-dad": {
    bg: "#FEF2DC",
    accent: "#F29F3D",
    skin: "#DFAA89",
    hair: "#3B4254",
    outfit: "#1D3557",
  },
  "warm-grandma": {
    bg: "#E4F3EE",
    accent: "#2E7D67",
    skin: "#E6B497",
    hair: "#CBD5E1",
    outfit: "#2E7D67",
  },
  "warm-sister": {
    bg: "#FDECD9",
    accent: "#F07158",
    skin: "#ECC0A4",
    hair: "#201E2E",
    outfit: "#F29F3D",
  },
  "warm-uncle": {
    bg: "#E8EEF7",
    accent: "#2B4C7E",
    skin: "#D99F7C",
    hair: "#374151",
    outfit: "#335C81",
  },
  "warm-friend": {
    bg: "#F7E9F0",
    accent: "#C85A82",
    skin: "#E6B392",
    hair: "#2A2438",
    outfit: "#B84A6F",
  },
};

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
  const p = PALETTES[style] ?? PALETTES["warm-mom"];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 rounded-[12px] ${className}`}
      aria-hidden="true"
    >
      <rect width="80" height="80" rx="20" fill={p.bg} />
      <circle cx="66" cy="14" r="6" fill={p.accent} fillOpacity="0.18" />
      <circle cx="14" cy="64" r="8" fill={p.accent} fillOpacity="0.12" />
      {/* Shoulders */}
      <path
        d="M16 74C16 58 26 50 40 50C54 50 64 58 64 74"
        fill={p.outfit}
      />
      {/* Hair back */}
      <circle cx="40" cy="31" r="17" fill={p.hair} />
      {/* Face */}
      <circle cx="40" cy="33" r="13.5" fill={p.skin} />
      {/* Warm smile */}
      <path
        d="M35 37.5C36.6 39.6 43.4 39.6 45 37.5"
        stroke="#5A2A27"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Eyes */}
      <circle cx="35.2" cy="31.5" r="1.6" fill="#162642" />
      <circle cx="44.8" cy="31.5" r="1.6" fill="#162642" />
      {/* Rosy cheeks */}
      <circle cx="31.5" cy="35" r="2.2" fill="#E85D44" fillOpacity="0.28" />
      <circle cx="48.5" cy="35" r="2.2" fill="#E85D44" fillOpacity="0.28" />
      {/* Bindi for warm-mom / warm-grandma */}
      {(style === "warm-mom" || style === "warm-grandma") && (
        <circle cx="40" cy="27.2" r="1.4" fill="#C93B22" />
      )}
      {/* Glasses for warm-dad / warm-grandma */}
      {(style === "warm-dad" || style === "warm-grandma") && (
        <g stroke="#162642" strokeWidth="1.4" opacity="0.75">
          <circle cx="35" cy="31.5" r="3.6" fill="none" />
          <circle cx="45" cy="31.5" r="3.6" fill="none" />
          <line x1="38.6" y1="31.5" x2="41.4" y2="31.5" />
        </g>
      )}
    </svg>
  );
}

export function WelcomeFamilyIllustration() {
  return (
    <svg
      viewBox="0 0 360 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full max-w-sm mx-auto"
      aria-hidden="true"
    >
      <rect width="360" height="240" rx="32" fill="#FFFDF9" stroke="#EADFCC" strokeWidth="2" />
      <circle cx="75" cy="54" r="36" fill="#FEF2DC" />
      <circle cx="290" cy="184" r="42" fill="#FDE8E2" />
      {/* Connection arc */}
      <path
        d="M112 108C150 62 210 62 248 108"
        stroke="#E85D44"
        strokeWidth="3"
        strokeDasharray="6 6"
        strokeLinecap="round"
      />
      {/* Sound wave badge */}
      <rect x="148" y="64" width="64" height="32" rx="16" fill="#162642" />
      <path d="M167 80V80M174 74V86M180 71V89M186 74V86M193 78V82" stroke="#FBBA58" strokeWidth="3" strokeLinecap="round" />

      {/* Left card: Student in Bengaluru */}
      <g transform="translate(40,94)">
        <rect width="92" height="106" rx="22" fill="#F3ECE1" stroke="#EADFCC" />
        <circle cx="46" cy="40" r="20" fill="#1D3557" />
        <circle cx="46" cy="42" r="15" fill="#E6B392" />
        <circle cx="41" cy="40" r="1.7" fill="#162642" />
        <circle cx="51" cy="40" r="1.7" fill="#162642" />
        <path d="M40 47C42.5 49.5 49.5 49.5 52 47" stroke="#5A2A27" strokeWidth="2" strokeLinecap="round" />
        <rect x="18" y="72" width="56" height="18" rx="9" fill="#162642" />
        <text x="46" y="84" textAnchor="middle" fill="#FFFDF9" fontSize="9" fontWeight="700">
          EN • BLR
        </text>
      </g>

      {/* Right card: Maa in Jaipur */}
      <g transform="translate(228,94)">
        <rect width="92" height="106" rx="22" fill="#FDE8E2" stroke="#F6C8BC" />
        <circle cx="46" cy="40" r="20" fill="#242A3D" />
        <circle cx="46" cy="42" r="15" fill="#E9B596" />
        <circle cx="46" cy="35" r="1.5" fill="#C93B22" />
        <circle cx="41" cy="40" r="1.7" fill="#162642" />
        <circle cx="51" cy="40" r="1.7" fill="#162642" />
        <path d="M40 47C42.5 49.5 49.5 49.5 52 47" stroke="#5A2A27" strokeWidth="2" strokeLinecap="round" />
        <rect x="18" y="72" width="56" height="18" rx="9" fill="#E85D44" />
        <text x="46" y="84" textAnchor="middle" fill="#FFFDF9" fontSize="9" fontWeight="700">
          हिन्दी • JAI
        </text>
      </g>
    </svg>
  );
}
