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

    let spoken = false;
    const doSpeak = () => {
      if (spoken) return;
      spoken = true;
      const voices = window.speechSynthesis.getVoices();
      const lowerLang = lang.toLowerCase();
      const prefix = lowerLang.split("-")[0];
      const matched =
        voices.find((v) => v.lang.toLowerCase() === lowerLang) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
        // Devanagari script fallback when mr-IN browser voice is missing
        (prefix === "mr"
          ? voices.find((v) => v.lang.toLowerCase().startsWith("hi"))
          : undefined);
      if (matched) {
        utterance.voice = matched;
        utterance.lang = matched.lang;
      }
      window.speechSynthesis.speak(utterance);
    };

    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.addEventListener("voiceschanged", doSpeak, { once: true });
      setTimeout(doSpeak, 150);
    } else {
      doSpeak();
    }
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
