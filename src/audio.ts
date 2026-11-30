export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = false;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.14,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.55), start + duration);
      // Punchy audibility for firing, impacts, and intercepts without clipping
      const scaledVol = Math.min(0.42, volume * 4.5);
      gain.gain.setValueAtTime(scaledVol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    } catch {
      // Ignore audio errors
    }
  }

  private playNote(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delaySec: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(Math.min(0.42, volume), start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    } catch {
      // Ignore audio errors
    }
  }

  public playWaveClear(): void {
    this.playNote(523.25, 0.12, 'triangle', 0.24, 0);
    this.playNote(659.25, 0.12, 'triangle', 0.24, 0.09);
    this.playNote(783.99, 0.14, 'triangle', 0.26, 0.18);
    this.playNote(1046.5, 0.3, 'triangle', 0.28, 0.28);
  }

  public playBossDefeat(): void {
    this.playNote(523.25, 0.14, 'triangle', 0.26, 0);
    this.playNote(659.25, 0.14, 'triangle', 0.26, 0.1);
    this.playNote(783.99, 0.14, 'triangle', 0.28, 0.2);
    this.playNote(1046.5, 0.18, 'triangle', 0.3, 0.3);
    this.playNote(1318.5, 0.38, 'sine', 0.3, 0.44);
  }

  public playMerge(): void {
    // Satisfying sci-fi tier-up synthesis chord
    this.playNote(440, 0.12, 'sine', 0.24, 0);
    this.playNote(659.25, 0.14, 'sine', 0.26, 0.08);
    this.playNote(880, 0.18, 'triangle', 0.28, 0.16);
    this.playNote(1318.5, 0.32, 'triangle', 0.3, 0.25);
  }

  public playDefenseBreach(): void {
    this.playNote(210, 0.22, 'sawtooth', 0.25, 0);
    this.playNote(145, 0.32, 'sawtooth', 0.28, 0.22);
  }

  public playBossWarning(): void {
    for (let i = 0; i < 3; i++) {
      const base = i * 0.42;
      this.playNote(660, 0.16, 'sawtooth', 0.2, base);
      this.playNote(440, 0.18, 'sawtooth', 0.2, base + 0.17);
    }
  }
}
