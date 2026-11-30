/**
 * Web Audio API synthesizer for focus & break chime notifications.
 * Works natively in all modern browsers without external asset files.
 */

export type AlertIntensityLevel = "SOFT" | "NORMAL" | "STRONG";
export type BreathSoundPhase = "INHALE" | "HOLD_IN" | "EXHALE" | "HOLD_OUT";
export type BreathingAmbientKind = "NONE" | "RAIN" | "DRONE";

class SoundEffects {
  private ctx: AudioContext | null = null;
  private alarmInterval: ReturnType<typeof setInterval> | null = null;
  private alarmTimeout: ReturnType<typeof setTimeout> | null = null;
  private isAlarmPlaying = false;
  private ambientGain: GainNode | null = null;
  private ambientStopCleanup: (() => void) | null = null;
  private activeAmbientKind: BreathingAmbientKind = "NONE";

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Helper: Pola tiga bunyi (three-tone chime).
   */
  private playThreeTonePattern(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;

    // Normalisasi volume 0..1
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    if (vol <= 0) return;

    // Karakter nada berdasarkan intensitas:
    // SOFT: A4, C#5, E5 (harmoni lembut, nada hangat)
    // NORMAL: C5, E5, G5 (nada do-mi-sol jernih, seimbang)
    // STRONG: E5, G#5, B5 (nada tinggi tegas, lebih menonjol)
    let notes: number[];
    let baseGain: number;
    let oscType: OscillatorType;

    switch (intensity) {
      case "SOFT":
        notes = [440.0, 554.37, 659.25];
        baseGain = 0.15;
        oscType = "sine";
        break;
      case "STRONG":
        notes = [659.25, 830.61, 987.77];
        baseGain = 0.35;
        oscType = "triangle";
        break;
      case "NORMAL":
      default:
        notes = [523.25, 659.25, 783.99];
        baseGain = 0.25;
        oscType = "sine";
        break;
    }

    const effectiveGain = baseGain * vol;
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      // Attack & decay envelope
      gain.gain.setValueAtTime(0, now + idx * 0.16);
      gain.gain.linearRampToValueAtTime(effectiveGain, now + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.45);
    });
  }

  /**
   * Bunyi berulang sampai ditutup (maks 60 detik) dengan pola tiga bunyi.
   */
  startRepeatingAlarm(
    intensity: AlertIntensityLevel = "NORMAL",
    volumePercent: number = 80,
    onAutoStop?: () => void
  ) {
    if (this.isAlarmPlaying) return;
    this.isAlarmPlaying = true;

    // Bunyi pertama langsung diputar
    this.playThreeTonePattern(intensity, volumePercent);

    // Ulangi pola tiga bunyi setiap 2.4 detik
    this.alarmInterval = setInterval(() => {
      if (!this.isAlarmPlaying) return;
      this.playThreeTonePattern(intensity, volumePercent);
    }, 2400);

    // Batas waktu maksimal 60 detik untuk auto-stop
    this.alarmTimeout = setTimeout(() => {
      this.stopRepeatingAlarm();
      onAutoStop?.();
    }, 60000);
  }

  /**
   * Menghentikan bunyi alarm seketika saat ditutup.
   */
  stopRepeatingAlarm() {
    this.isAlarmPlaying = false;
    if (this.alarmInterval) {
      clearInterval(this.alarmInterval);
      this.alarmInterval = null;
    }
    if (this.alarmTimeout) {
      clearTimeout(this.alarmTimeout);
      this.alarmTimeout = null;
    }
  }

  /**
   * Memutar 1 sampel pola tiga bunyi untuk tombol "Tes bunyi".
   */
  playAlarmSample(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
    this.playThreeTonePattern(intensity, volumePercent);
  }

  get isAlarmActive(): boolean {
    return this.isAlarmPlaying;
  }

  /**
   * Chime lembut saat sesi fokus selesai (1x play)
   */
  playSessionComplete(volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;

    const notes = [392.0, 523.25, 659.25, 783.99]; // G4, C5, E5, G5
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.15);

      gain.gain.setValueAtTime(0, now + idx * 0.15);
      gain.gain.linearRampToValueAtTime(0.2 * vol, now + idx * 0.15 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.6);
    });
  }

  /**
   * Chime rileks saat waktu istirahat selesai (C5 -> E5 -> G4)
   */
  playBreakComplete(volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;

    const notes = [523.25, 659.25, 392.0];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.2);

      gain.gain.setValueAtTime(0, now + idx * 0.2);
      gain.gain.linearRampToValueAtTime(0.2 * vol, now + idx * 0.2 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.2 + 0.8);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.2);
      osc.stop(now + idx * 0.2 + 0.8);
    });
  }

  /**
   * Klik halus saat tombol timer ditekan
   */
  playClick() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  /**
   * Nada panduan transisi fase Box Breathing (lembut & tanpa klik keras di speaker)
   */
  playBreathPhaseCue(phase: BreathSoundPhase, volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    if (vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";

    if (phase === "INHALE") {
      // Nada naik hangat C4 -> E4
      osc.frequency.setValueAtTime(261.63, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.55);
      return;
    }

    if (phase === "EXHALE") {
      // Nada turun menenangkan E4 -> A3
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(220.0, now + 0.42);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.65);
      return;
    }

    // HOLD_IN / HOLD_OUT: sentuhan chime lembut
    const holdFreq = phase === "HOLD_IN" ? 392.0 : 293.66;
    osc.frequency.setValueAtTime(holdFreq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08 * vol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  /**
   * Generator suara latar sintetis untuk meditasi tanpa file MP3 eksternal
   */
  startBreathingAmbient(kind: BreathingAmbientKind, volumePercent: number = 60) {
    if (kind === "NONE") {
      this.stopBreathingAmbient();
      return;
    }

    if (this.activeAmbientKind === kind && this.ambientGain) {
      this.setBreathingAmbientVolume(volumePercent);
      return;
    }

    this.stopBreathingAmbient();
    const ctx = this.getContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    const targetGain = (kind === "RAIN" ? 0.16 : 0.07) * vol;

    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.6);
    masterGain.connect(ctx.destination);

    if (kind === "RAIN") {
      // Pink/brown-tinted noise buffer 3 detik dengan lowpass filter hangat
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = output[i];
        output[i] *= 2.8;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(680, now);

      noiseSource.connect(filter);
      filter.connect(masterGain);
      noiseSource.start(now);

      this.ambientGain = masterGain;
      this.activeAmbientKind = kind;
      this.ambientStopCleanup = () => {
        try {
          noiseSource.stop();
          noiseSource.disconnect();
          filter.disconnect();
        } catch {
          // Abaikan node yang sudah berhenti
        }
      };
      return;
    }

    // DRONE: pad harmonis 174Hz + 261.63Hz lewat lowpass halus
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(174.0, now);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(261.63, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(masterGain);

    osc1.start(now);
    osc2.start(now);

    this.ambientGain = masterGain;
    this.activeAmbientKind = kind;
    this.ambientStopCleanup = () => {
      try {
        osc1.stop();
        osc2.stop();
        osc1.disconnect();
        osc2.disconnect();
        filter.disconnect();
      } catch {
        // Abaikan node yang sudah berhenti
      }
    };
  }

  setBreathingAmbientVolume(volumePercent: number) {
    if (!this.ctx || !this.ambientGain || this.activeAmbientKind === "NONE") return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    const targetGain = (this.activeAmbientKind === "RAIN" ? 0.16 : 0.07) * vol;
    this.ambientGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), this.ctx.currentTime, 0.1);
  }

  stopBreathingAmbient() {
    const cleanup = this.ambientStopCleanup;
    const gain = this.ambientGain;
    this.ambientStopCleanup = null;
    this.ambientGain = null;
    this.activeAmbientKind = "NONE";

    if (this.ctx && gain) {
      const now = this.ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      } catch {
        // Abaikan
      }
      setTimeout(() => {
        cleanup?.();
        try {
          gain.disconnect();
        } catch {
          // Abaikan
        }
      }, 170);
    } else {
      cleanup?.();
    }
  }
}

export const soundEffects = new SoundEffects();

export function startRepeatingAlarm(
  intensity: AlertIntensityLevel = "NORMAL",
  volumePercent: number = 80,
  onAutoStop?: () => void
) {
  soundEffects.startRepeatingAlarm(intensity, volumePercent, onAutoStop);
}

export function stopRepeatingAlarm() {
  soundEffects.stopRepeatingAlarm();
}

export function playAlarmSample(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
  soundEffects.playAlarmSample(intensity, volumePercent);
}

export function playBreathPhaseCue(phase: BreathSoundPhase, volumePercent: number = 80) {
  soundEffects.playBreathPhaseCue(phase, volumePercent);
}

export function startBreathingAmbient(kind: BreathingAmbientKind, volumePercent: number = 60) {
  soundEffects.startBreathingAmbient(kind, volumePercent);
}

export function stopBreathingAmbient() {
  soundEffects.stopBreathingAmbient();
}

export function setBreathingAmbientVolume(volumePercent: number) {
  soundEffects.setBreathingAmbientVolume(volumePercent);
}
