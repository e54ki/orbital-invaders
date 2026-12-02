export type BgmMode = 'normal' | 'chill' | 'boss' | 'overclock';

const SECTOR_KEY_OFFSETS = [0, 2, 5, -2, 3] as const;

// 8-bar Epic Space Battle (A Minor / Heroic Sci-Fi Orchestra) chord progressions in MIDI offsets relative to A
const NORMAL_CHORDS: readonly (readonly number[])[] = [
  // Section A: Fleet Launch — Am -> F -> C -> G (Classic Heroic Space Opera)
  [0, 3, 7, 12], // Am
  [-4, 0, 3, 8], // Fmaj7
  [-9, -5, -2, 3], // Cadd9
  [-2, 2, 5, 10], // Gsus4 -> G
  // Section B: Deep Space Charge — Dm -> Am -> F -> E7
  [-7, -4, 0, 5], // Dm7
  [0, 3, 7, 12], // Am
  [-4, 0, 3, 8], // Fmaj7
  [-5, -1, 2, 7] // E7 -> resolves heroically into Am
];

const BOSS_CHORDS: readonly (readonly number[])[] = [
  // Section A: Dreadnought Assault — Am -> Fm -> Dm -> E7
  [0, 3, 7, 12],
  [-4, -1, 3, 8],
  [-7, -4, 0, 5],
  [-5, -1, 2, 7],
  // Section B: Final Stand — Am -> Bb -> F -> E7
  [0, 3, 7, 12],
  [1, 5, 8, 13],
  [-4, 0, 3, 8],
  [-5, -1, 2, 7]
];

const NORMAL_BASS = [0, -4, -9, -2, -7, 0, -4, -5] as const;
const BOSS_BASS = [0, -4, -7, -5, 0, 1, -4, -5] as const;

// 128-step (8-bar, 16th-note) Heroic Space Battle Brass/Horn Lead (semitones from A4 = MIDI 69)
const NORMAL_LEAD: readonly (number | null)[] = [
  // Bar 1 (Am — bold heroic brass fanfare)
  0, null, null, null, 7, null, null, 5, 3, null, null, null, 7, null, 12, null,
  // Bar 2 (F — soaring sustained fifths)
  8, null, null, null, 12, null, 10, null, 8, null, 7, null, 5, null, null, null,
  // Bar 3 (C — bright orbital ascent)
  3, null, null, null, 7, null, 10, null, 12, null, null, 14, 15, null, 12, null,
  // Bar 4 (G — triumphant cadence)
  14, null, null, null, 12, null, 10, null, 7, null, null, null, null, null, 5, 7,
  // Bar 5 (Dm — dramatic B-section swell)
  10, null, null, null, 12, null, 14, null, 17, null, null, 15, 14, null, 12, null,
  // Bar 6 (Am — heroic leap)
  12, null, null, null, 15, null, 14, null, 12, null, 10, null, 7, null, null, null,
  // Bar 7 (F — climax high brass)
  12, null, 14, null, 15, null, 17, null, 19, null, null, 17, 15, null, 14, null,
  // Bar 8 (E7 — dramatic turnaround into Bar 1)
  16, null, null, null, 15, null, 14, null, 11, null, 12, null, 14, null, 16, null
];

const BOSS_LEAD: readonly (number | null)[] = [
  // Bar 1 (Am — menacing imperial horns)
  0, null, 3, null, 7, null, null, 6, 3, null, 0, null, 7, null, 12, null,
  // Bar 2 (Fm — dark tension)
  8, null, null, 11, 12, null, 11, null, 8, null, 7, null, 3, null, 6, null,
  // Bar 3 (Dm — relentless charge)
  5, null, 8, null, 12, null, 10, null, 8, null, 10, 12, 14, null, 12, null,
  // Bar 4 (E7 — rising brass threat)
  11, null, null, 12, 11, null, 7, null, 11, null, 14, null, 16, null, 11, null,
  // Bar 5 (Am high — full fleet clash)
  12, null, 15, null, 19, null, null, 18, 15, null, 12, null, 19, null, 24, null,
  // Bar 6 (Bb Neapolitan — epic dark climax)
  13, null, null, 17, 20, null, 17, null, 13, null, 12, null, 8, null, 7, null,
  // Bar 7 (F — desperate heroism)
  12, null, 15, null, 17, null, 19, null, 20, null, 19, null, 17, null, 15, null,
  // Bar 8 (E7 — climactic flourish)
  16, null, 15, 14, 12, null, 14, 15, 16, null, 19, null, 23, null, 19, null
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Procedural lush stereo space-hall reverb impulse response
function createSpaceReverbImpulse(ctx: AudioContext, durationSec = 2.1, decay = 2.8): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * Math.min(1, i / (ctx.sampleRate * 0.015));
      const white = Math.random() * 2 - 1;
      lp = lp * 0.68 + white * 0.32; // Warm cosmic hall tail
      data[i] = lp * env;
    }
  }
  return buffer;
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
  private bgmReverbSend: GainNode | null = null;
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
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private ensureBgmNodes(ctx: AudioContext): void {
    if (this.bgmMasterGain && this.bgmDuckGain && this.bgmFilter) return;

    const master = ctx.createGain();
    const duck = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const compressor = ctx.createDynamicsCompressor();

    filter.type = 'lowpass';
    filter.frequency.value = this.getTargetFilterFreq();
    filter.Q.value = 0.65;

    compressor.threshold.value = -12;
    compressor.knee.value = 14;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.16;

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

    delay.delayTime.value = 0.35;
    feedback.gain.value = 0.3;
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2200;
    echoWet.gain.value = 0.34;

    echoSend.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(echoWet);
    echoWet.connect(master);

    // Wide Cosmic Hall Reverb bus (ConvolverNode for epic orchestral depth)
    const reverbSend = ctx.createGain();
    const convolver = ctx.createConvolver();
    const reverbWet = ctx.createGain();
    convolver.buffer = createSpaceReverbImpulse(ctx, 2.2, 2.7);
    reverbWet.gain.value = 0.48;

    reverbSend.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(master);

    this.bgmMasterGain = master;
    this.bgmDuckGain = duck;
    this.bgmFilter = filter;
    this.bgmEchoSend = echoSend;
    this.bgmReverbSend = reverbSend;
  }

  private getEffectiveBgmGain(): number {
    return Math.max(0.0001, Math.min(0.46, this.bgmVolume * 0.42));
  }

  private getTargetFilterFreq(): number {
    if (this.bgmMode === 'chill') return 2200;
    if (this.bgmMode === 'boss') return 7200;
    if (this.bgmMode === 'overclock') return 6800;
    return 5600;
  }

  private getStepDurationSec(): number {
    const bpm =
      this.bgmMode === 'overclock' ? 142 : this.bgmMode === 'boss' ? 136 : this.bgmMode === 'chill' ? 104 : 124;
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
    const bassRoot = 33 + bassRoots[bar] + keyShift;

    // Part 1: Lush Cinematic Space Strings & Choir Pad
    if (stepInBar === 0) {
      const padMidis = [
        57 + chord[0] + keyShift,
        57 + chord[1] + keyShift,
        57 + chord[2] + keyShift,
        57 + chord[3] + keyShift
      ];
      this.triggerSpacePad(
        ctx,
        dest,
        padMidis,
        time,
        stepDur * 16.2,
        isChill ? 0.055 : isBoss ? 0.075 : 0.068
      );
      this.triggerSubBass(ctx, dest, midiToFreq(bassRoot), time, stepDur * (isChill ? 14 : 7.5), isBoss ? 0.34 : 0.28);
      if (!isChill && (bar === 0 || bar === 4)) {
        this.triggerNoisePerc(ctx, dest, time, 0.55, 5200, isBoss ? 0.14 : 0.1, true);
      }
    }

    // Part 2: Driving 16th/8th Analog Synth Pulse Bass
    const playPulseBass = isBoss || isOc ? true : isChill ? stepInBar % 4 === 0 : stepInBar % 2 === 0;
    if (playPulseBass) {
      const octJump = stepInBar % 4 === 2 ? 12 : stepInBar % 8 === 7 ? 7 : 0;
      const accent = stepInBar % 4 === 0 ? 1.15 : 0.82;
      this.triggerSpaceBass(
        ctx,
        dest,
        midiToFreq(bassRoot + 12 + octJump),
        time,
        stepDur * (isChill ? 2.2 : 0.92),
        (isBoss ? 0.18 : isChill ? 0.1 : 0.15) * accent
      );
    }

    // Part 3: Heroic Space Brass / Horn Lead Melody
    const leadSeq = isBoss ? BOSS_LEAD : NORMAL_LEAD;
    const leadNote = leadSeq[step];
    if (leadNote !== null && (!isChill || stepInBar % 4 === 0)) {
      const leadMidi = 69 + leadNote + keyShift;
      let holdSteps = 1;
      while (holdSteps < 4 && leadSeq[(step + holdSteps) % 128] === null) {
        holdSteps += 1;
      }
      this.triggerEpicBrassLead(
        ctx,
        dest,
        midiToFreq(leadMidi),
        time,
        stepDur * (holdSteps * 0.94),
        isChill ? 0.06 : isOc ? 0.135 : isBoss ? 0.145 : 0.125
      );
    }

    // Part 4: Crystalline Starlight Arpeggio
    if (stepInBar % 2 === 0 && (!isChill || stepInBar % 4 === 0)) {
      const arpNote = chord[(stepInBar / 2) % chord.length];
      const oct = stepInBar >= 8 ? 12 : 0;
      this.triggerStarArp(
        ctx,
        dest,
        midiToFreq(69 + arpNote + oct + keyShift),
        time,
        stepDur * (isChill ? 3.2 : 1.7),
        isChill ? 0.05 : isOc ? 0.075 : 0.058
      );
    }

    // Part 5: Cinematic Taiko Battle Drums & Space Percussion
    if (!isChill) {
      if (stepInBar === 0 || stepInBar === 8 || ((isBoss || isOc) && (stepInBar === 6 || stepInBar === 14))) {
        this.triggerTaikoKick(ctx, dest, time, isBoss ? 0.44 : 0.36);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerNoisePerc(ctx, dest, time, 0.18, 1900, isBoss ? 0.22 : 0.17, true);
        this.triggerTaikoKick(ctx, dest, time, isBoss ? 0.24 : 0.18);
      } else if (stepInBar % 2 === 1 || (isBoss && stepInBar % 2 === 0)) {
        this.triggerNoisePerc(ctx, dest, time, 0.032, 7400, isOc ? 0.075 : 0.055, false);
      }
    } else if (stepInBar === 0) {
      this.triggerTaikoKick(ctx, dest, time, 0.22);
    }
  }

  private triggerSpacePad(
    ctx: AudioContext,
    dest: AudioNode,
    midis: readonly number[],
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, time);
      filter.frequency.linearRampToValueAtTime(1950, time + duration * 0.45);
      filter.frequency.linearRampToValueAtTime(1100, time + duration);
      filter.Q.value = 0.7;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.32, duration * 0.2));
      gain.gain.setValueAtTime(vol * 0.85, time + duration * 0.75);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      filter.connect(gain);
      gain.connect(dest);
      if (this.bgmReverbSend) gain.connect(this.bgmReverbSend);

      const perVoice = 1 / Math.max(1, midis.length);
      for (const midi of midis) {
        const baseFreq = midiToFreq(midi);
        for (const detune of [-7, 7]) {
          const osc = ctx.createOscillator();
          const vGain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(baseFreq, time);
          osc.detune.setValueAtTime(detune, time);
          vGain.gain.value = perVoice * 0.5;
          osc.connect(vGain);
          vGain.connect(filter);
          osc.start(time);
          osc.stop(time + duration + 0.03);
        }
      }
    } catch {
      // Ignore audio errors
    }
  }

  private triggerSubBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerSpaceBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, time);
      filter.frequency.exponentialRampToValueAtTime(240, time + duration);
      filter.Q.value = 1.6;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerEpicBrassLead(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, time);
      filter.frequency.exponentialRampToValueAtTime(3600, time + Math.min(0.09, duration * 0.28));
      filter.frequency.exponentialRampToValueAtTime(1750, time + duration);
      filter.Q.value = 1.1;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.045, duration * 0.16));
      gain.gain.setValueAtTime(vol * 0.85, time + duration * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      filter.connect(gain);
      gain.connect(dest);
      if (this.bgmEchoSend) gain.connect(this.bgmEchoSend);
      if (this.bgmReverbSend) gain.connect(this.bgmReverbSend);

      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(detune, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + duration + 0.03);
      }

      const hornSub = ctx.createOscillator();
      const subGain = ctx.createGain();
      hornSub.type = 'triangle';
      hornSub.frequency.setValueAtTime(freq * 0.5, time);
      subGain.gain.value = 0.42;
      hornSub.connect(subGain);
      subGain.connect(filter);
      hornSub.start(time);
      hornSub.stop(time + duration + 0.03);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerStarArp(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain);
      gain.connect(dest);
      if (this.bgmEchoSend) gain.connect(this.bgmEchoSend);
      if (this.bgmReverbSend) gain.connect(this.bgmReverbSend);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private triggerTaikoKick(ctx: AudioContext, dest: AudioNode, time: number, vol: number): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      if (this.bgmReverbSend) gain.connect(this.bgmReverbSend);
      osc.start(time);
      osc.stop(time + 0.24);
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
    vol: number,
    sendReverb = false
  ): void {
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = sendReverb ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(filterFreq, time);
      if (sendReverb) filter.Q.value = 0.85;
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      if (sendReverb && this.bgmReverbSend) {
        gain.connect(this.bgmReverbSend);
      }
      src.start(time);
      src.stop(time + duration + 0.02);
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
