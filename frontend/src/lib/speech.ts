import { LanguageCode } from "./types";

export function speakWithBrowser(text: string, lang: LanguageCode | string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/^\[Demo[^\]]*\]\s*/i, "").trim();
    if (!cleaned) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = lang;
    utterance.rate = 0.94;
    utterance.pitch = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.split("-")[0].toLowerCase()));
    if (matched) utterance.voice = matched;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser speech errors gracefully
  }
}

export async function playBase64AudioOrBrowser(options: {
  audioBase64?: string | null;
  mimeType?: string | null;
  text: string;
  language: LanguageCode;
  useBrowserFallback?: boolean;
}): Promise<void> {
  if (options.audioBase64 && typeof window !== "undefined") {
    try {
      const mime = options.mimeType || "audio/wav";
      const audio = new Audio(`data:${mime};base64,${options.audioBase64}`);
      await audio.play();
      return;
    } catch {
      // Fallback to browser TTS if autoplay blocked or decode failed
    }
  }
  if (options.useBrowserFallback !== false) {
    speakWithBrowser(options.text, options.language);
  }
}
