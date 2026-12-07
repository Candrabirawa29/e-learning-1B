import type { BreathPhase } from "@/lib/focus/breathing-logic";

const INDONESIAN_COUNTDOWN_WORDS: Record<number, string> = {
  1: "satu",
  2: "dua",
  3: "tiga",
  4: "empat",
  5: "lima",
  6: "enam",
  7: "tujuh",
  8: "delapan",
  9: "sembilan",
  10: "sepuluh",
  11: "sebelas",
  12: "dua belas",
  13: "tiga belas",
  14: "empat belas",
  15: "lima belas",
};

const PHASE_VOICE_INTRO: Record<BreathPhase, string> = {
  INHALE: "Tarik napas",
  HOLD_IN: "Tahan",
  EXHALE: "Hembuskan",
  HOLD_OUT: "Tahan",
};

export interface BreathVoicePrompt {
  text: string;
  isPhaseIntro: boolean;
}

/**
 * Menentukan teks suara pemandu per detik pada fase Box Breathing.
 * Detik pertama fase menyebutkan instruksi fase ("Tarik napas", "Tahan", "Hembuskan"),
 * lalu detik-detik sisanya menghitung mundur ("tiga", "dua", "satu") agar sinkron dengan angka di layar
 * tanpa tumpang tindih saat mata tertutup.
 */
export function getBreathVoicePrompt(
  phase: BreathPhase,
  remainingSec: number,
  durationSec: number
): BreathVoicePrompt | null {
  const safeRemaining = Math.round(remainingSec);
  const safeDuration = Math.round(durationSec);

  if (safeRemaining < 1 || safeDuration < 1) {
    return null;
  }

  if (safeRemaining >= safeDuration) {
    return {
      text: PHASE_VOICE_INTRO[phase],
      isPhaseIntro: true,
    };
  }

  const word = INDONESIAN_COUNTDOWN_WORDS[safeRemaining] ?? String(safeRemaining);
  return {
    text: word,
    isPhaseIntro: false,
  };
}

export function getBreathCompletionVoicePrompt(): string {
  return "Sesi selesai. Napas normal.";
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

class BreathingVoiceGuide {
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private listenerAttached = false;

  private pickBestIndonesianVoice(): SpeechSynthesisVoice | null {
    if (!isSpeechSynthesisSupported()) return null;

    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return this.cachedVoice;

    const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("id"));
    if (idVoices.length === 0) return null;

    // Prioritaskan suara bahasa Indonesia paling natural di Chrome / Edge / mobile
    const preferred =
      idVoices.find((v) => /google\s+bahasa\s+indonesia/i.test(v.name)) ||
      idVoices.find((v) => /gadis|ardi|natural|online/i.test(v.name)) ||
      idVoices[0];

    this.cachedVoice = preferred ?? null;
    return this.cachedVoice;
  }

  private ensureVoiceListener() {
    if (!isSpeechSynthesisSupported() || this.listenerAttached) return;
    this.listenerAttached = true;
    this.pickBestIndonesianVoice();
    window.speechSynthesis.addEventListener?.("voiceschanged", () => {
      this.pickBestIndonesianVoice();
    });
  }

  speak(text: string, options?: { volumePercent?: number; isPhaseIntro?: boolean }) {
    if (!isSpeechSynthesisSupported() || !text.trim()) return;
    this.ensureVoiceListener();

    const synth = window.speechSynthesis;
    const vol = Math.max(0.1, Math.min(1, (options?.volumePercent ?? 80) / 100));

    try {
      // Hentikan ucapan sebelumnya agar hitungan detik tidak menumpuk atau terlambat
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "id-ID";
      utterance.volume = vol;
      utterance.rate = options?.isPhaseIntro ? 0.94 : 1.02;
      utterance.pitch = 0.96;

      const voice = this.cachedVoice ?? this.pickBestIndonesianVoice();
      if (voice) {
        utterance.voice = voice;
      }

      synth.speak(utterance);
    } catch {
      // Abaikan jika browser memblokir autoplay audio sebelum interaksi
    }
  }

  speakPhaseCountdown(
    phase: BreathPhase,
    remainingSec: number,
    durationSec: number,
    volumePercent: number = 80
  ) {
    const prompt = getBreathVoicePrompt(phase, remainingSec, durationSec);
    if (!prompt) return;
    this.speak(prompt.text, {
      volumePercent,
      isPhaseIntro: prompt.isPhaseIntro,
    });
  }

  speakComplete(volumePercent: number = 80) {
    this.speak(getBreathCompletionVoicePrompt(), {
      volumePercent,
      isPhaseIntro: true,
    });
  }

  stop() {
    if (!isSpeechSynthesisSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Abaikan
    }
  }
}

export const breathingVoiceGuide = new BreathingVoiceGuide();

export function speakBreathPhaseCountdown(
  phase: BreathPhase,
  remainingSec: number,
  durationSec: number,
  volumePercent: number = 80
) {
  breathingVoiceGuide.speakPhaseCountdown(phase, remainingSec, durationSec, volumePercent);
}

export function speakBreathComplete(volumePercent: number = 80) {
  breathingVoiceGuide.speakComplete(volumePercent);
}

export function stopBreathVoiceGuidance() {
  breathingVoiceGuide.stop();
}
