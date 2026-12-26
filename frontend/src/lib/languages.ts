import { LanguageCode } from "./types";

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  nativeName: string;
  greeting: string;
  shortTag: string;
  priority: boolean;
}

export const LANGUAGES: LanguageMeta[] = [
  {
    code: "hi-IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    greeting: "नमस्ते",
    shortTag: "HI",
    priority: true,
  },
  {
    code: "en-IN",
    name: "English",
    nativeName: "English",
    greeting: "Hello",
    shortTag: "EN",
    priority: true,
  },
  {
    code: "ta-IN",
    name: "Tamil",
    nativeName: "தமிழ்",
    greeting: "வணக்கம்",
    shortTag: "TA",
    priority: true,
  },
  {
    code: "te-IN",
    name: "Telugu",
    nativeName: "తెలుగు",
    greeting: "నమస్కారం",
    shortTag: "TE",
    priority: true,
  },
  {
    code: "mr-IN",
    name: "Marathi",
    nativeName: "मराठी",
    greeting: "नमस्कार",
    shortTag: "MR",
    priority: true,
  },
  {
    code: "kn-IN",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    greeting: "ನಮಸ್ಕಾರ",
    shortTag: "KN",
    priority: false,
  },
  {
    code: "bn-IN",
    name: "Bengali",
    nativeName: "বাংলা",
    greeting: "নমস্কার",
    shortTag: "BN",
    priority: false,
  },
  {
    code: "gu-IN",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    greeting: "નમસ્તે",
    shortTag: "GU",
    priority: false,
  },
];

export function getLanguageMeta(code: string | null | undefined): LanguageMeta {
  return (
    LANGUAGES.find((l) => l.code === code) ?? {
      code: "en-IN",
      name: "English",
      nativeName: "English",
      greeting: "Hello",
      shortTag: "EN",
      priority: true,
    }
  );
}

export function formatRelativeDays(isoDate: string | null | undefined): string {
  if (!isoDate) return "Not contacted yet";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Recently";
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    const diffHours = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60)));
    return diffHours < 2 ? "Just now" : `${diffHours} hours ago`;
  }
  if (diffDays === 1) return "Yesterday";
  return `${diffDays} days ago`;
}

export function formatFriendlyDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
