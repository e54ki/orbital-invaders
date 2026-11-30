export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = false;
  private lastImmediateToneAt = 0;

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
    if (delaySec === 0) {
      const nowMs = performance.now();
      if (nowMs - this.lastImmediateToneAt < 18) return;
      this.lastImmediateToneAt = nowMs;
    }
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

  public playSectorWarp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + 0.25;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, start);
      osc.frequency.exponentialRampToValueAtTime(1480, start + 2.2);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 2.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 2.5);
    } catch {
      // Ignore audio errors
    }
    this.playNote(523.25, 0.22, 'sine', 0.24, 0.7);
    this.playNote(783.99, 0.24, 'sine', 0.26, 1.15);
    this.playNote(1046.5, 0.42, 'triangle', 0.3, 1.65);
  }

  public playPhaseShift(): void {
    this.playNote(320, 0.14, 'sawtooth', 0.22, 0);
    this.playNote(480, 0.16, 'sawtooth', 0.24, 0.13);
    this.playNote(640, 0.26, 'sawtooth', 0.26, 0.27);
  }

  public playOverclock(): void {
    this.playNote(587.33, 0.12, 'triangle', 0.24, 0);
    this.playNote(880, 0.14, 'triangle', 0.26, 0.09);
    this.playNote(1174.66, 0.28, 'sine', 0.28, 0.19);
  }

  public playSniperLock(): void {
    this.playNote(1120, 0.07, 'sine', 0.14, 0);
    this.playNote(1420, 0.08, 'sine', 0.16, 0.08);
  }

  public playUfoAppear(): void {
    this.playNote(880, 0.08, 'sine', 0.18, 0);
    this.playNote(1108.73, 0.08, 'sine', 0.18, 0.09);
    this.playNote(1318.51, 0.12, 'sine', 0.2, 0.18);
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

  public playAdvanceThrust(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + 0.42;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, start);
      osc.frequency.exponentialRampToValueAtTime(880, start + 1.35);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.55);
    } catch {
      // Ignore audio errors
    }
  }

  public playRetreatEscape(): void {
    // 1) Critical damage alarm beeps -> 2) downward escape burn -> 3) retro-brake landing in previous wave
    this.playNote(540, 0.12, 'square', 0.2, 0.06);
    this.playNote(540, 0.12, 'square', 0.2, 0.38);
    this.playNote(540, 0.12, 'square', 0.22, 0.7);
    this.playNote(540, 0.12, 'square', 0.23, 1.02);
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + 1.38;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, start);
      osc.frequency.exponentialRampToValueAtTime(88, start + 0.95);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.25, start + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.05);

      // Retro-thruster braking tone as squadron settles at bottom of previous wave
      const brakeStart = ctx.currentTime + 2.35;
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(240, brakeStart);
      osc2.frequency.exponentialRampToValueAtTime(130, brakeStart + 0.65);
      gain2.gain.setValueAtTime(0.001, brakeStart);
      gain2.gain.linearRampToValueAtTime(0.18, brakeStart + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, brakeStart + 0.7);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(brakeStart);
      osc2.stop(brakeStart + 0.7);
    } catch {
      // Ignore audio errors
    }
  }

  public playBossWarning(): void {
    for (let i = 0; i < 3; i++) {
      const base = i * 0.42;
      this.playNote(660, 0.16, 'sawtooth', 0.2, base);
      this.playNote(440, 0.18, 'sawtooth', 0.2, base + 0.17);
    }
  }

  public playGlitchWarning(): void {
    // Weird glitchy electronic arpeggio!
    const freqs = [920, 260, 1240, 180, 1080, 310];
    freqs.forEach((f, idx) => {
      this.playNote(f, 0.055, idx % 2 === 0 ? 'square' : 'sawtooth', 0.16, idx * 0.055);
    });
  }

  public playEmpPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, start);
      osc.frequency.exponentialRampToValueAtTime(110, start + 0.45);
      gain.gain.setValueAtTime(0.24, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    } catch {
      // Ignore audio errors
    }
  }

  public playMissileLaunch(): void {
    this.playTone(390, 0.12, 'triangle', 0.055);
  }
}
