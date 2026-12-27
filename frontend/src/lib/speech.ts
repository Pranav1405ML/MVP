import { LanguageCode } from "./types";

export function speakWithBrowser(
  text: string,
  lang: LanguageCode | string,
  waitForEnd = false
): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/^\[Demo[^\]]*\]\s*/i, "").trim();
      if (!cleaned) {
        finish();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = lang;
      utterance.rate = 0.94;
      utterance.pitch = 1.02;
      if (waitForEnd) {
        utterance.onend = finish;
        utterance.onerror = finish;
      }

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
        if (!waitForEnd) {
          finish();
        } else {
          setTimeout(finish, 15000);
        }
      };

      if (window.speechSynthesis.getVoices().length === 0) {
        window.speechSynthesis.addEventListener("voiceschanged", doSpeak, {
          once: true,
        });
        setTimeout(doSpeak, 150);
      } else {
        doSpeak();
      }
    } catch {
      finish();
    }
  });
}

let activePlaybackAudio: HTMLAudioElement | null = null;
let activePlaybackResolve: (() => void) | null = null;

export function stopAllSpeechPlayback(): void {
  if (activePlaybackAudio) {
    try {
      activePlaybackAudio.pause();
      activePlaybackAudio.src = "";
    } catch {
      // ignore cleanup errors
    }
    activePlaybackAudio = null;
  }
  if (activePlaybackResolve) {
    const resolve = activePlaybackResolve;
    activePlaybackResolve = null;
    resolve();
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function playBase64AudioOrBrowser(options: {
  audioBase64?: string | null;
  mimeType?: string | null;
  text: string;
  language: LanguageCode;
  useBrowserFallback?: boolean;
  waitForEnd?: boolean;
}): Promise<void> {
  if (options.audioBase64 && typeof window !== "undefined") {
    try {
      stopAllSpeechPlayback();
      const mime = options.mimeType || "audio/wav";
      const audio = new Audio(`data:${mime};base64,${options.audioBase64}`);
      activePlaybackAudio = audio;
      await audio.play();
      if (options.waitForEnd) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (activePlaybackAudio === audio) {
              activePlaybackAudio = null;
            }
            if (activePlaybackResolve === finish) {
              activePlaybackResolve = null;
            }
            resolve();
          };
          activePlaybackResolve = finish;
          audio.addEventListener("ended", finish, { once: true });
          audio.addEventListener("error", finish, { once: true });
          setTimeout(finish, 20000);
        });
      }
      return;
    } catch {
      activePlaybackAudio = null;
      // Fallback to browser TTS if autoplay blocked or decode failed
    }
  }
  if (options.useBrowserFallback !== false) {
    await speakWithBrowser(
      options.text,
      options.language,
      Boolean(options.waitForEnd)
    );
  }
}
