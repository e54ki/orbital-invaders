export type BgmMode = 'normal' | 'chill' | 'boss' | 'overclock';

const SECTOR_KEY_OFFSETS = [0, 2, 5, -2, 3] as const;

// 8-bar (A + B section) Sci-Fi Space Shooter (A Dorian / cosmic) chord progressions in MIDI offsets relative to A
const NORMAL_CHORDS: readonly (readonly number[])[] = [
  // Section A: Cosmic Space Shooter (Am9 -> D9 -> Fmaj7 -> G6)
  [0, 3, 7, 14], // Am9
  [-7, -3, 0, 5], // D9 (Dorian F# = classic SF space feel!)
  [-4, 0, 4, 7], // Fmaj7
  [-2, 2, 7, 10], // G6
  // Section B: Orbital Lift-off (Dm9 -> Em7 -> Fmaj7 -> E7sus4)
  [-7, -4, 0, 7], // Dm9
  [-5, -2, 2, 7], // Em7
  [-4, 0, 4, 11], // Fmaj7#11 shimmer
  [-5, 0, 2, 7] // E7sus4 -> resolves into Am
];

const BOSS_CHORDS: readonly (readonly number[])[] = [
  // Section A: Tense Sci-Fi Boss (Am -> Fm -> Dm -> E7)
  [0, 3, 7, 12],
  [-4, -1, 3, 8],
  [-7, -4, 0, 5],
  [-5, -1, 2, 7],
  // Section B: Escalation (Am -> Bb -> Dm -> E7)
  [0, 3, 7, 12],
  [1, 5, 8, 13],
  [-7, -4, 0, 5],
  [-5, -1, 2, 7]
];

const NORMAL_BASS = [0, -7, -4, -2, -7, -5, -4, -5] as const;
const BOSS_BASS = [0, -4, -7, -5, 0, 1, -7, -5] as const;

// 128-step (8-bar, 16th-note) Retro Sci-Fi Space Shooter lead melodies (semitones from A4 = MIDI 69)
const NORMAL_LEAD: readonly (number | null)[] = [
  // Bar 1 (Am9)
  0, null, 7, null, 12, null, 14, 12, 9, null, 7, null, 12, null, null, null,
  // Bar 2 (D9 - Dorian F# = +9 gives iconic SF lift!)
  9, null, 12, 14, 17, null, 14, 12, 9, null, 7, 9, 12, null, 7, null,
  // Bar 3 (Fmaj7)
  8, null, 12, null, 16, null, 14, 12, 11, null, 12, 14, 16, null, 12, null,
  // Bar 4 (G6)
  14, null, 12, 10, 7, null, 10, 12, 14, null, 17, 14, 12, null, 7, null,
  // Bar 5 (Dm9 - Section B soaring orbital theme)
  14, null, 17, null, 19, null, 17, 14, 12, null, 14, 12, 9, null, null, null,
  // Bar 6 (Em7)
  16, null, 19, null, 21, null, 19, 16, 14, null, 16, 14, 12, null, null, null,
  // Bar 7 (Fmaj7#11 cosmic climax)
  19, null, 16, 14, 12, null, 16, 19, 23, null, 19, 16, 14, null, 12, null,
  // Bar 8 (E7sus4 -> warp turnaround)
  14, null, 12, 11, 7, null, 11, 14, 16, 14, 16, 19, 21, null, 16, null
];

const BOSS_LEAD: readonly (number | null)[] = [
  // Bar 1 (Am)
  0, 0, 3, 0, 7, null, 6, 3, 0, 0, 7, 6, 12, null, 11, 7,
  // Bar 2 (Fm)
  8, 8, 11, 8, 12, null, 11, 8, 7, null, 8, 7, 3, null, 6, null,
  // Bar 3 (Dm)
  5, 5, 8, 5, 12, null, 10, 8, 5, 8, 10, 12, 14, null, 12, 8,
  // Bar 4 (E7)
  11, null, 12, 11, 7, null, 4, 7, 11, 12, 14, 15, 16, null, 11, null,
  // Bar 5 (Am high)
  12, 12, 15, 12, 19, null, 18, 15, 12, 15, 18, 19, 24, null, 23, 19,
  // Bar 6 (Bb Neapolitan tension!)
  13, 13, 17, 13, 20, null, 17, 13, 12, null, 13, 12, 8, null, 7, null,
  // Bar 7 (Dm)
  14, 14, 17, 14, 20, null, 17, 14, 12, 14, 17, 19, 20, null, 17, 14,
  // Bar 8 (E7 frantic run)
  16, 15, 14, 12, 11, 12, 14, 16, 19, 18, 16, 14, 16, null, 19, null
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Create authentic NES/Famicom pulse PeriodicWave (duty = 0.25 or 0.125)
function createPulseWave(ctx: AudioContext, duty: number): PeriodicWave {
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    // Fourier series of pulse wave with given duty cycle
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    imag[n] = 0;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = false;
  public bgmEnabled = false;
  private bgmVolume = 0.65;
  private bgmMode: BgmMode = 'normal';
  private bgmSector = 1;

  private bgmMasterGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmEchoSend: GainNode | null = null;
  private pulse25Wave: PeriodicWave | null = null;
  private pulse125Wave: PeriodicWave | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmTimerId: number | null = null;
  private bgmNextStepTime = 0;
  private bgmStep = 0;

  private lastImmediateToneAt = 0;

  private getOrCreateContext(): AudioContext | null {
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

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    return this.getOrCreateContext();
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Stepped 8-bit LFSR-style noise crunch
    let hold = 0;
    for (let i = 0; i < len; i++) {
      if (i % 4 === 0) hold = Math.random() < 0.5 ? 1 : -1;
      data[i] = hold;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private ensureBgmNodes(ctx: AudioContext): void {
    if (!this.pulse25Wave) this.pulse25Wave = createPulseWave(ctx, 0.25);
    if (!this.pulse125Wave) this.pulse125Wave = createPulseWave(ctx, 0.125);
    if (this.bgmMasterGain && this.bgmDuckGain && this.bgmFilter) return;

    const master = ctx.createGain();
    const duck = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const compressor = ctx.createDynamicsCompressor();

    filter.type = 'lowpass';
    filter.frequency.value = this.getTargetFilterFreq();
    filter.Q.value = 0.7;

    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;

    master.gain.value = this.bgmEnabled ? this.getEffectiveBgmGain() : 0.0001;
    duck.gain.value = 1;

    master.connect(duck);
    duck.connect(filter);
    filter.connect(compressor);
    compressor.connect(ctx.destination);

    // Sci-Fi Space Echo bus (dotted-8th feedback delay -> dark cosmic tail)
    const echoSend = ctx.createGain();
    const delay = ctx.createDelay(1.0);
    const feedback = ctx.createGain();
    const echoFilter = ctx.createBiquadFilter();
    const echoWet = ctx.createGain();

    delay.delayTime.value = 0.33; // ~dotted-8th cosmic space echo
    feedback.gain.value = 0.28;
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2100;
    echoWet.gain.value = 0.36;

    echoSend.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(echoWet);
    echoWet.connect(master);

    this.bgmMasterGain = master;
    this.bgmDuckGain = duck;
    this.bgmFilter = filter;
    this.bgmEchoSend = echoSend;
  }

  private getEffectiveBgmGain(): number {
    // Balanced against bright 25%/12.5% pulse harmonics + space echo so BGM 大 matches SE cleanly
    return Math.max(0.0001, Math.min(0.4, this.bgmVolume * 0.35));
  }

  private getTargetFilterFreq(): number {
    if (this.bgmMode === 'chill') return 2600;
    if (this.bgmMode === 'boss') return 6200;
    if (this.bgmMode === 'overclock') return 5800;
    return 5400;
  }

  private getStepDurationSec(): number {
    const bpm =
      this.bgmMode === 'overclock' ? 152 : this.bgmMode === 'boss' ? 144 : this.bgmMode === 'chill' ? 120 : 134;
    return 60 / bpm / 4; // 16th note
  }

  public unlockAudio(): void {
    if (!this.bgmEnabled && !this.enabled) return;
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    if (this.bgmEnabled) {
      this.startBgmLoop();
    }
  }

  public setBgmConfig(enabled: boolean, volume: number): void {
    this.bgmEnabled = enabled;
    this.bgmVolume = Math.max(0.1, Math.min(1, volume));

    if (!enabled) {
      this.stopBgmLoop();
      return;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    this.ensureBgmNodes(ctx);
    if (this.bgmMasterGain) {
      this.bgmMasterGain.gain.setTargetAtTime(this.getEffectiveBgmGain(), ctx.currentTime, 0.08);
    }
    this.startBgmLoop();
  }

  public setBgmState(mode: BgmMode, sector: number): void {
    const changed = this.bgmMode !== mode || this.bgmSector !== sector;
    this.bgmMode = mode;
    this.bgmSector = Math.max(1, Math.floor(sector));
    if (changed && this.ctx && this.bgmFilter) {
      this.bgmFilter.frequency.setTargetAtTime(this.getTargetFilterFreq(), this.ctx.currentTime, 0.3);
    }
  }

  public duckBgm(durationSec = 1.6): void {
    if (!this.bgmEnabled || !this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    try {
      this.bgmDuckGain.gain.cancelScheduledValues(now);
      this.bgmDuckGain.gain.setTargetAtTime(0.32, now, 0.05);
      this.bgmDuckGain.gain.setTargetAtTime(1.0, now + Math.max(0.4, durationSec), 0.25);
    } catch {
      // Ignore audio automation errors
    }
  }

  private startBgmLoop(): void {
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    this.ensureBgmNodes(ctx);
    if (this.bgmMasterGain) {
      this.bgmMasterGain.gain.setTargetAtTime(this.getEffectiveBgmGain(), ctx.currentTime, 0.1);
    }
    if (this.bgmTimerId !== null) return;
    this.bgmNextStepTime = ctx.currentTime + 0.05;
    this.bgmTimerId = window.setInterval(() => this.scheduleBgmSteps(), 50);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
    if (this.ctx && this.bgmMasterGain) {
      try {
        this.bgmMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      } catch {
        // Ignore
      }
    }
  }

  private scheduleBgmSteps(): void {
    if (!this.bgmEnabled || !this.ctx || !this.bgmMasterGain) return;
    if (this.ctx.state !== 'running') return;

    const lookAhead = 0.18;
    const now = this.ctx.currentTime;
    if (this.bgmNextStepTime < now - 0.15) {
      this.bgmNextStepTime = now + 0.04;
    }

    while (this.bgmNextStepTime < now + lookAhead) {
      this.playBgmStep(this.ctx, this.bgmMasterGain, this.bgmStep, this.bgmNextStepTime);
      this.bgmNextStepTime += this.getStepDurationSec();
      this.bgmStep = (this.bgmStep + 1) % 128;
    }
  }

  private playBgmStep(ctx: AudioContext, dest: AudioNode, step: number, time: number): void {
    const bar = Math.floor(step / 16) % 8;
    const stepInBar = step % 16;
    const stepDur = this.getStepDurationSec();
    const keyShift = SECTOR_KEY_OFFSETS[(this.bgmSector - 1) % SECTOR_KEY_OFFSETS.length];
    const isBoss = this.bgmMode === 'boss';
    const isChill = this.bgmMode === 'chill';
    const isOc = this.bgmMode === 'overclock';

    const chords = isBoss ? BOSS_CHORDS : NORMAL_CHORDS;
    const bassRoots = isBoss ? BOSS_BASS : NORMAL_BASS;
    const chord = chords[bar];
    const bassRoot = 45 + bassRoots[bar] + keyShift; // A2 NES triangle bass range!

    // Channel 1: Authentic NES Triangle Bass (clean octave/fifth bounce)
    if (stepInBar % 2 === 0 || isBoss || isOc) {
      const jump = stepInBar % 4 === 2 ? 12 : stepInBar % 4 === 3 ? 7 : 0;
      const playBass = !isChill || stepInBar % 2 === 0;
      if (playBass) {
        this.triggerRetroVoice(ctx, dest, {
          freq: midiToFreq(bassRoot + jump),
          time,
          duration: stepDur * (isChill ? 1.5 : 0.9),
          wave: 'triangle',
          gain: isBoss ? 0.34 : isChill ? 0.26 : 0.3
        });
      }
    }

    // Channel 2: Iconic 25% Duty Pulse Lead Melody (8-bar A+B arcade theme!)
    const leadSeq = isBoss ? BOSS_LEAD : NORMAL_LEAD;
    const leadNote = leadSeq[step];
    if (leadNote !== null && (!isChill || stepInBar % 2 === 0)) {
      const leadMidi = 69 + leadNote + keyShift;
      const nextNote = leadSeq[(step + 1) % 128];
      const holdSteps = nextNote === null ? 1.9 : 0.92;
      this.triggerRetroVoice(ctx, dest, {
        freq: midiToFreq(leadMidi),
        time,
        duration: stepDur * holdSteps,
        wave: this.pulse25Wave ?? 'square',
        gain: isChill ? 0.08 : isOc ? 0.13 : isBoss ? 0.145 : 0.125,
        vibrato: holdSteps > 1.5,
        sendToEcho: true
      });
    }

    // Channel 3: Classic 12.5% Duty Pulse Rapid Chiptune Chord-Trill Arpeggio!
    if (stepInBar % 4 === 0 && (!isChill || stepInBar % 8 === 0)) {
      const chordMidis = [
        57 + chord[0] + keyShift,
        57 + chord[1] + keyShift,
        57 + chord[2] + keyShift,
        57 + chord[3] + keyShift
      ];
      this.triggerChipArpChord(
        ctx,
        dest,
        chordMidis,
        time,
        stepDur * (isChill ? 3.5 : 3.7),
        this.pulse125Wave ?? 'square',
        isChill ? 0.045 : isOc ? 0.088 : 0.07
      );
    }

    // Cosmic Orbital Ping (high crystalline SF starlight ping on bar boundaries into Space Echo!)
    if (stepInBar === 0 && bar % 2 === 0) {
      const pingMidi = 81 + chord[3] + keyShift;
      this.triggerRetroVoice(ctx, dest, {
        freq: midiToFreq(pingMidi),
        time,
        duration: stepDur * 2.6,
        wave: 'sine',
        gain: isChill ? 0.065 : 0.08,
        sendToEcho: true
      });
    }

    // Channel 4: Authentic 8-bit Noise & Pitch-Drop Percussion
    if (!isChill) {
      if (stepInBar % 4 === 0 || ((isBoss || isOc) && stepInBar === 10)) {
        this.triggerRetroKick(ctx, dest, time, isBoss ? 0.34 : 0.28);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerNoisePerc(ctx, dest, time, 0.095, 2200, isBoss ? 0.19 : 0.15);
      } else if (stepInBar % 2 === 1 || (isBoss && stepInBar % 2 === 0)) {
        this.triggerNoisePerc(ctx, dest, time, 0.025, 6200, isOc ? 0.085 : 0.065);
      }
    } else if (stepInBar === 0 || stepInBar === 8) {
      this.triggerRetroKick(ctx, dest, time, 0.18);
    }
  }

  private triggerRetroVoice(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      freq: number;
      time: number;
      duration: number;
      wave: OscillatorType | PeriodicWave;
      gain: number;
      vibrato?: boolean;
      sendToEcho?: boolean;
    }
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (typeof opts.wave === 'string') {
        osc.type = opts.wave as OscillatorType;
      } else {
        osc.setPeriodicWave(opts.wave);
      }
      osc.frequency.setValueAtTime(opts.freq, opts.time);

      // Subtle classic 8-bit vibrato on held lead notes
      if (opts.vibrato) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(6.8, opts.time);
        lfoGain.gain.setValueAtTime(opts.freq * 0.012, opts.time);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(opts.time + 0.04);
        lfo.stop(opts.time + opts.duration + 0.02);
      }

      // Crisp 8-bit gated envelope (fast attack, solid sustain, clean cut)
      gain.gain.setValueAtTime(0.0001, opts.time);
      gain.gain.linearRampToValueAtTime(opts.gain, opts.time + 0.004);
      gain.gain.setValueAtTime(opts.gain * 0.85, opts.time + Math.max(0.01, opts.duration * 0.72));
      gain.gain.exponentialRampToValueAtTime(0.0001, opts.time + opts.duration);

      osc.connect(gain);
      gain.connect(dest);
      if (opts.sendToEcho && this.bgmEchoSend) {
        gain.connect(this.bgmEchoSend);
      }
      osc.start(opts.time);
      osc.stop(opts.time + opts.duration + 0.015);
    } catch {
      // Ignore audio errors
    }
  }

  // Single-oscillator rapid 8-bit chord arpeggio (NES/GameBoy/C64 style!)
  private triggerChipArpChord(
    ctx: AudioContext,
    dest: AudioNode,
    midis: readonly number[],
    time: number,
    duration: number,
    wave: OscillatorType | PeriodicWave,
    vol: number
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (typeof wave === 'string') {
        osc.type = wave as OscillatorType;
      } else {
        osc.setPeriodicWave(wave);
      }
      const tick = 0.042; // Classic ~24Hz 8-bit rapid arp stepping
      const steps = Math.max(1, Math.floor(duration / tick));
      for (let i = 0; i < steps; i++) {
        const freq = midiToFreq(midis[i % midis.length]);
        osc.frequency.setValueAtTime(freq, time + i * tick);
      }
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + duration + 0.015);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerRetroKick(ctx: AudioContext, dest: AudioNode, time: number, vol: number): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, time);
      osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.12);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerNoisePerc(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    duration: number,
    filterFreq: number,
    vol: number
  ): void {
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(filterFreq, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time);
      src.stop(time + duration + 0.01);
    } catch {
      // Ignore audio errors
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
    this.duckBgm(2.2);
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
    this.playNote(440, 0.12, 'sine', 0.24, 0);
    this.playNote(659.25, 0.14, 'sine', 0.26, 0.08);
    this.playNote(880, 0.18, 'triangle', 0.28, 0.16);
    this.playNote(1318.5, 0.32, 'triangle', 0.3, 0.25);
  }

  public playDefenseBreach(): void {
    this.duckBgm(1.6);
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
    this.duckBgm(1.8);
    for (let i = 0; i < 3; i++) {
      const base = i * 0.42;
      this.playNote(660, 0.16, 'sawtooth', 0.2, base);
      this.playNote(440, 0.18, 'sawtooth', 0.2, base + 0.17);
    }
  }

  public playGlitchWarning(): void {
    this.duckBgm(1.2);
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

  public playAchievementFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playNote(f, idx === 3 ? 0.32 : 0.11, 'triangle', 0.22, idx * 0.085);
    });
  }

  public playSupplyEvent(): void {
    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, idx) => {
      this.playNote(f, 0.16, 'sine', 0.2, idx * 0.09);
    });
  }

  public playLaunchWarp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, start);
      osc.frequency.exponentialRampToValueAtTime(980, start + 0.42);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    } catch {
      // Ignore audio errors
    }
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      this.playNote(f, idx === 3 ? 0.26 : 0.1, 'triangle', 0.16, 0.06 + idx * 0.065);
    });
  }
}
