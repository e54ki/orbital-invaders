export type BgmMode = 'normal' | 'chill' | 'boss' | 'overclock';

const SECTOR_KEY_OFFSETS = [0, 2, 5, -2, 3] as const;

// 8-bar Heroic Major Space Opera Battle (C Major + bVII->I Starfleet Fanfare!) in MIDI offsets relative to A
const NORMAL_CHORDS: readonly (readonly number[])[] = [
  // Section A: Starfleet Launch — C -> G -> Am7 -> Fmaj7 (Bright Heroic Space Anthem)
  [3, 7, 10, 15], // C major
  [-2, 2, 5, 10], // G major
  [0, 3, 7, 10], // Am7
  [-4, 0, 3, 7], // Fmaj7
  // Section B: Galactic Charge — Bb -> C -> F -> Gsus4 (Classic Sci-Fi Heroic Lift!)
  [1, 5, 8, 13], // Bb major (bVII space adventure lift!)
  [3, 7, 10, 15], // C major (triumphant resolution)
  [-4, 0, 3, 8], // F major
  [-2, 3, 5, 10] // G7sus4 -> bright turnaround into C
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

const NORMAL_BASS = [3, -2, 0, -4, 1, 3, -4, -2] as const;
const BOSS_BASS = [0, -4, -7, -5, 0, 1, -4, -5] as const;

// 128-step (8-bar, 16th-note) Bright Heroic Space Fanfare Lead (semitones from A4 = MIDI 69; C5 = +3)
const NORMAL_LEAD: readonly (number | null)[] = [
  // Bar 1 (C — bright heroic fifth leap C -> G -> E -> G -> C!)
  3, null, null, null, 10, null, 7, null, 10, null, 12, null, 15, null, null, null,
  // Bar 2 (G — soaring triumphant answer D -> B -> G -> A -> B)
  14, null, null, 12, 10, null, 7, null, 5, null, 7, null, 10, null, 14, null,
  // Bar 3 (Am7 — adventurous sweep C -> E -> G -> E -> C)
  15, null, null, 14, 12, null, 10, null, 7, null, 10, null, 12, null, null, null,
  // Bar 4 (Fmaj7 — hopeful lift A -> C -> E -> D -> C)
  8, null, 10, null, 12, null, 15, null, 14, null, 12, null, 10, null, 7, null,
  // Bar 5 (Bb — Star-Wars style space-adventure bVII fanfare!)
  13, null, null, null, 10, null, 13, null, 17, null, null, 15, 13, null, 10, null,
  // Bar 6 (C — glorious major resolution!)
  15, null, null, null, 19, null, 15, null, 12, null, 15, null, 19, null, null, null,
  // Bar 7 (F — soaring high sky climax)
  20, null, 19, null, 17, null, 15, null, 12, null, 15, null, 17, null, 19, null,
  // Bar 8 (Gsus4 -> G — energetic turnaround back to C!)
  17, null, null, 15, 14, null, 10, null, 12, null, 14, null, 17, null, 14, null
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

// Soft-clipping overdrive curve for cinematic brass, plasma cannons, and explosions
function createDriveCurve(amount = 28): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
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
  private sfxMasterGain: GainNode | null = null;
  private sfxDriveNode: WaveShaperNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmTimerId: number | null = null;
  private bgmNextStepTime = 0;
  private bgmStep = 0;

  private lastImmediateToneAt = 0;
  private lastShotAt = 0;
  private lastHitAt = 0;
  private lastExplosionAt = 0;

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

    compressor.threshold.value = -6;
    compressor.knee.value = 10;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.008;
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
    return Math.max(0.0001, Math.min(0.68, this.bgmVolume * 0.62));
  }

  private getTargetFilterFreq(): number {
    if (this.bgmMode === 'chill') return 2600;
    if (this.bgmMode === 'boss') return 7200;
    if (this.bgmMode === 'overclock') return 7400;
    return 6400;
  }

  private getStepDurationSec(): number {
    const bpm =
      this.bgmMode === 'overclock' ? 148 : this.bgmMode === 'boss' ? 140 : this.bgmMode === 'chill' ? 114 : 134;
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

    // Part 1: Lush Cinematic Space Strings & Choir Pad + Trailer Horn BRAAM on section starts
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
        stepDur * 16.4,
        isChill ? 0.095 : isBoss ? 0.135 : 0.12
      );
      this.triggerSubBass(ctx, dest, midiToFreq(bassRoot), time, stepDur * (isChill ? 14 : 9), isBoss ? 0.42 : 0.34);
      if (!isChill && (bar === 0 || bar === 4)) {
        // Epic Space-Battle Horn BRAAM + Crash Swell!
        this.triggerCinematicBraam(ctx, dest, midiToFreq(bassRoot + 12), time, stepDur * 11, isBoss ? 0.24 : 0.19);
        this.triggerNoisePerc(ctx, dest, time, 0.7, 4600, isBoss ? 0.22 : 0.16, true);
      }
    }

    // Part 2: Driving 16th/8th Analog Synth Pulse Bass
    const playPulseBass = isBoss || isOc ? true : isChill ? stepInBar % 4 === 0 : stepInBar % 2 === 0;
    if (playPulseBass) {
      const octJump = stepInBar % 4 === 2 ? 12 : stepInBar % 8 === 7 ? 7 : 0;
      const accent = stepInBar % 4 === 0 ? 1.2 : 0.85;
      this.triggerSpaceBass(
        ctx,
        dest,
        midiToFreq(bassRoot + 12 + octJump),
        time,
        stepDur * (isChill ? 2.2 : 0.94),
        (isBoss ? 0.24 : isChill ? 0.12 : 0.2) * accent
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
        stepDur * (holdSteps * 0.96),
        isChill ? 0.085 : isOc ? 0.19 : isBoss ? 0.21 : 0.18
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
        isChill ? 0.055 : isOc ? 0.08 : 0.06
      );
    }

    // Part 5: Cinematic Taiko Battle Drums & Timpani Fill-ins
    if (!isChill) {
      const isFillBar = bar === 3 || bar === 7;
      if (
        stepInBar === 0 ||
        stepInBar === 8 ||
        ((isBoss || isOc) && (stepInBar === 6 || stepInBar === 14)) ||
        (isFillBar && (stepInBar === 12 || stepInBar === 14 || stepInBar === 15))
      ) {
        this.triggerTaikoKick(ctx, dest, time, isBoss ? 0.56 : 0.46);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerNoisePerc(ctx, dest, time, 0.22, 1650, isBoss ? 0.28 : 0.22, true);
        this.triggerTaikoKick(ctx, dest, time, isBoss ? 0.3 : 0.24);
      } else if (stepInBar % 2 === 1 || (isBoss && stepInBar % 2 === 0)) {
        this.triggerNoisePerc(ctx, dest, time, 0.036, 6800, isOc ? 0.095 : 0.07, false);
      }
    } else if (stepInBar === 0) {
      this.triggerTaikoKick(ctx, dest, time, 0.28);
    }
  }

  private triggerCinematicBraam(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    vol: number
  ): void {
    try {
      const filter = ctx.createBiquadFilter();
      const drive = ctx.createWaveShaper();
      const gain = ctx.createGain();

      drive.curve = createDriveCurve(16);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, time);
      filter.frequency.exponentialRampToValueAtTime(2200, time + 0.14);
      filter.frequency.exponentialRampToValueAtTime(420, time + duration);
      filter.Q.value = 1.4;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      drive.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      if (this.bgmReverbSend) gain.connect(this.bgmReverbSend);

      for (const mult of [0.5, 1, 1.5]) {
        for (const det of [-8, 8]) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq * mult, time);
          osc.detune.setValueAtTime(det, time);
          osc.connect(drive);
          osc.start(time);
          osc.stop(time + duration + 0.03);
        }
      }
    } catch {
      // Ignore audio errors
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

  private ensureSfxBus(ctx: AudioContext): { out: GainNode; drive: WaveShaperNode; rev: GainNode } {
    if (this.sfxMasterGain && this.sfxDriveNode && this.sfxReverbSend) {
      return { out: this.sfxMasterGain, drive: this.sfxDriveNode, rev: this.sfxReverbSend };
    }
    const master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -5;
    comp.knee.value = 8;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.002;
    comp.release.value = 0.1;

    master.gain.value = 1.0;
    master.connect(comp);
    comp.connect(ctx.destination);

    const drive = ctx.createWaveShaper();
    drive.curve = createDriveCurve(34);
    drive.oversample = '2x';
    const driveOut = ctx.createGain();
    driveOut.gain.value = 0.72;
    drive.connect(driveOut);
    driveOut.connect(master);

    const revSend = ctx.createGain();
    const conv = ctx.createConvolver();
    const revWet = ctx.createGain();
    conv.buffer = createSpaceReverbImpulse(ctx, 1.45, 2.9);
    revWet.gain.value = 0.36;

    revSend.connect(conv);
    conv.connect(revWet);
    revWet.connect(master);

    this.sfxMasterGain = master;
    this.sfxDriveNode = drive;
    this.sfxReverbSend = revSend;
    return { out: master, drive, rev: revSend };
  }

  private playFilteredNoise(
    ctx: AudioContext,
    start: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    vol: number,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.2,
    reverbAmt = 0
  ): void {
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, freqStart), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);
      filter.Q.value = q;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + Math.min(0.015, duration * 0.15));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      if (reverbAmt > 0) {
        const send = ctx.createGain();
        send.gain.value = reverbAmt;
        gain.connect(send);
        send.connect(rev);
      }
      src.start(start);
      src.stop(start + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private playSynthNote(
    freq: number,
    duration: number,
    opts: {
      wave?: OscillatorType;
      volume?: number;
      delaySec?: number;
      detune?: number;
      filterStart?: number;
      filterEnd?: number;
      reverbAmt?: number;
      attack?: number;
    } = {}
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime + (opts.delaySec ?? 0);
      const vol = Math.min(0.36, opts.volume ?? 0.2);
      const attack = opts.attack ?? 0.012;
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterStart ?? 3800, start);
      filter.frequency.exponentialRampToValueAtTime(opts.filterEnd ?? 1600, start + duration);
      filter.Q.value = 0.9;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + Math.min(attack, duration * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      filter.connect(gain);
      gain.connect(out);
      if ((opts.reverbAmt ?? 0.3) > 0) {
        const send = ctx.createGain();
        send.gain.value = opts.reverbAmt ?? 0.3;
        gain.connect(send);
        send.connect(rev);
      }

      const detunes = opts.detune ? [-opts.detune, opts.detune] : [0];
      for (const d of detunes) {
        const osc = ctx.createOscillator();
        osc.type = opts.wave ?? 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        if (d !== 0) osc.detune.setValueAtTime(d, start);
        osc.connect(filter);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.14,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (delaySec === 0) {
      const nowMs = performance.now();
      if (nowMs - this.lastImmediateToneAt < 20) return;
      this.lastImmediateToneAt = nowMs;
    }
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = type === 'square' ? 'sawtooth' : type;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(45, freq * 0.58), start + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(5200, freq * 4.2), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.1), start + duration);
      filter.Q.value = 1.0;

      const scaledVol = Math.min(0.28, volume * 3.1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(scaledVol, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      if (duration >= 0.12) {
        const send = ctx.createGain();
        send.gain.value = 0.25;
        gain.connect(send);
        send.connect(rev);
      }
      osc.start(start);
      osc.stop(start + duration + 0.015);
    } catch {
      // Ignore audio errors
    }
  }

  // Heavy Explosive Plasma Cannon Shot (crack noise + driven plasma sweep + sub punch)
  public playPlayerShot(isManual = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (!isManual && nowMs - this.lastShotAt < 45) return;
    this.lastShotAt = nowMs;

    try {
      const { out, drive, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;
      const dur = isManual ? 0.14 : 0.1;
      const jitter = 0.94 + Math.random() * 0.12;

      // 1) Driven heavy plasma roar sweep ("ZUBAN!")
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime((isManual ? 1450 : 1080) * jitter, start);
      osc.frequency.exponentialRampToValueAtTime((isManual ? 95 : 110) * jitter, start + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isManual ? 4200 : 3100, start);
      filter.frequency.exponentialRampToValueAtTime(340, start + dur);
      filter.Q.value = 2.2;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(isManual ? 0.42 : 0.24, start + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(drive);
      if (isManual) gain.connect(rev);
      osc.start(start);
      osc.stop(start + dur + 0.02);

      // 2) Explosive muzzle blast transient noise
      this.playFilteredNoise(
        ctx,
        start,
        isManual ? 0.075 : 0.045,
        isManual ? 3800 : 2800,
        360,
        isManual ? 0.34 : 0.19,
        'bandpass',
        0.9,
        isManual ? 0.22 : 0.06
      );

      // 3) Chest-thumping sub recoil
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(isManual ? 210 : 175, start);
      sub.frequency.exponentialRampToValueAtTime(42, start + 0.085);
      subG.gain.setValueAtTime(isManual ? 0.38 : 0.22, start);
      subG.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
      sub.connect(subG);
      subG.connect(out);
      sub.start(start);
      sub.stop(start + 0.1);
    } catch {
      // Ignore audio errors
    }
  }

  // Explosive Armor Impact Hit Sound (when bullets slam into enemy hull)
  public playHitImpact(isCrit = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (!isCrit && nowMs - this.lastHitAt < 52) return;
    this.lastHitAt = nowMs;

    try {
      const { drive, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;
      const dur = isCrit ? 0.13 : 0.075;

      // Armor impact punch
      const punch = ctx.createOscillator();
      const pGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(isCrit ? 340 : 240, start);
      punch.frequency.exponentialRampToValueAtTime(48, start + dur);
      pGain.gain.setValueAtTime(isCrit ? 0.38 : 0.22, start);
      pGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      punch.connect(pGain);
      pGain.connect(drive);
      if (isCrit) pGain.connect(rev);
      punch.start(start);
      punch.stop(start + dur + 0.015);

      // Shrapnel burst crackle
      this.playFilteredNoise(
        ctx,
        start,
        isCrit ? 0.12 : 0.055,
        isCrit ? 4600 : 2600,
        320,
        isCrit ? 0.34 : 0.2,
        'bandpass',
        1.1,
        isCrit ? 0.25 : 0.05
      );
    } catch {
      // Ignore audio errors
    }
  }

  // High-velocity Railgun Instant Snipe (supersonic crack + shockwave explosion)
  public playSnipeShot(isCrit = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { drive, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isCrit ? 2600 : 1950, start);
      osc.frequency.exponentialRampToValueAtTime(65, start + 0.22);
      gain.gain.setValueAtTime(0.45, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain);
      gain.connect(drive);
      gain.connect(rev);
      osc.start(start);
      osc.stop(start + 0.26);

      this.playFilteredNoise(ctx, start, 0.2, 5200, 380, 0.38, 'bandpass', 1.1, 0.4);
      if (isCrit) {
        this.playSynthNote(1567.98, 0.28, { wave: 'sine', volume: 0.2, reverbAmt: 0.6 });
      }
    } catch {
      // Ignore audio errors
    }
  }

  // Massive Orbital Laser Beam (driven plasma roar + explosive shockwave)
  public playOrbitalBeam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.duckBgm(1.0);
    try {
      const { drive, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(145, start);
      sub.frequency.exponentialRampToValueAtTime(34, start + 0.72);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, start);
      lp.frequency.exponentialRampToValueAtTime(180, start + 0.72);
      subG.gain.setValueAtTime(0.0001, start);
      subG.gain.linearRampToValueAtTime(0.55, start + 0.025);
      subG.gain.exponentialRampToValueAtTime(0.0001, start + 0.76);
      sub.connect(lp);
      lp.connect(subG);
      subG.connect(drive);
      subG.connect(rev);
      sub.start(start);
      sub.stop(start + 0.78);

      const hi = ctx.createOscillator();
      const hiG = ctx.createGain();
      hi.type = 'sawtooth';
      hi.frequency.setValueAtTime(1800, start);
      hi.frequency.exponentialRampToValueAtTime(240, start + 0.64);
      hiG.gain.setValueAtTime(0.26, start);
      hiG.gain.exponentialRampToValueAtTime(0.0001, start + 0.66);
      hi.connect(hiG);
      hiG.connect(drive);
      hiG.connect(rev);
      hi.start(start);
      hi.stop(start + 0.68);

      this.playFilteredNoise(ctx, start, 0.72, 3600, 260, 0.42, 'bandpass', 0.8, 0.65);
    } catch {
      // Ignore audio errors
    }
  }

  // Heavy Saturated Space Explosion (small = "DOBAN!", medium = "DOGOON!", boss = massive detonation!)
  public playExplosion(kind: 'small' | 'medium' | 'boss' = 'small'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (kind === 'small') {
      const nowMs = performance.now();
      if (nowMs - this.lastExplosionAt < 45) return;
      this.lastExplosionAt = nowMs;
    }
    try {
      const { out, drive, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;
      const dur = kind === 'boss' ? 1.15 : kind === 'medium' ? 0.48 : 0.24;
      const subVol = kind === 'boss' ? 0.68 : kind === 'medium' ? 0.46 : 0.32;
      const noiseVol = kind === 'boss' ? 0.56 : kind === 'medium' ? 0.38 : 0.26;

      // 1) Super-deep seismic shockwave boom
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(kind === 'boss' ? 130 : 165, start);
      sub.frequency.exponentialRampToValueAtTime(24, start + dur * 0.85);
      subG.gain.setValueAtTime(subVol, start);
      subG.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      sub.connect(subG);
      subG.connect(out);
      subG.connect(drive);
      if (kind !== 'small') subG.connect(rev);
      sub.start(start);
      sub.stop(start + dur + 0.03);

      // 2) Saturated blast roar noise
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      const nGain = ctx.createGain();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(kind === 'boss' ? 2400 : 3000, start);
      lp.frequency.exponentialRampToValueAtTime(90, start + dur);
      lp.Q.value = 1.5;
      nGain.gain.setValueAtTime(0.0001, start);
      nGain.gain.linearRampToValueAtTime(noiseVol, start + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(drive);
      if (kind !== 'small') nGain.connect(rev);
      src.start(start);
      src.stop(start + dur + 0.03);

      // 3) Secondary debris shockwave for bosses
      if (kind === 'boss') {
        this.playFilteredNoise(ctx, start + 0.14, 0.75, 1600, 120, 0.36, 'lowpass', 1.0, 0.7);
      }
    } catch {
      // Ignore audio errors
    }
  }

  // Crystalline material pickup chime (scales with rarity)
  public playDropCollect(tier: 'common' | 'rare' | 'epic' = 'common'): void {
    if (tier === 'epic') {
      this.playSynthNote(1046.5, 0.16, { wave: 'sine', volume: 0.16, reverbAmt: 0.45 });
      this.playSynthNote(1318.51, 0.18, { wave: 'sine', volume: 0.16, delaySec: 0.05, reverbAmt: 0.5 });
      this.playSynthNote(1567.98, 0.26, { wave: 'triangle', volume: 0.18, delaySec: 0.1, reverbAmt: 0.55 });
    } else if (tier === 'rare') {
      this.playSynthNote(880, 0.14, { wave: 'sine', volume: 0.15, reverbAmt: 0.4 });
      this.playSynthNote(1318.51, 0.2, { wave: 'sine', volume: 0.16, delaySec: 0.055, reverbAmt: 0.45 });
    } else {
      this.playSynthNote(783.99, 0.12, { wave: 'sine', volume: 0.13, reverbAmt: 0.3 });
      this.playSynthNote(1046.5, 0.14, { wave: 'sine', volume: 0.13, delaySec: 0.04, reverbAmt: 0.35 });
    }
  }

  // Crisp Drone Point-Defense Intercept pulse
  public playIntercept(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImmediateToneAt < 28) return;
    this.lastImmediateToneAt = nowMs;
    this.playSynthNote(1240, 0.065, {
      wave: 'triangle',
      volume: 0.11,
      filterStart: 4200,
      filterEnd: 1400,
      reverbAmt: 0.15,
      attack: 0.003
    });
  }

  public playUpgrade(): void {
    this.playSynthNote(587.33, 0.1, { wave: 'triangle', volume: 0.15, reverbAmt: 0.3 });
    this.playSynthNote(880, 0.16, { wave: 'sine', volume: 0.16, delaySec: 0.05, reverbAmt: 0.4 });
  }

  public playPrestige(): void {
    this.duckBgm(1.8);
    const notes = [329.63, 440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === notes.length - 1 ? 0.65 : 0.22, {
        wave: 'sawtooth',
        volume: 0.16,
        delaySec: idx * 0.09,
        detune: 6,
        filterStart: 2800,
        filterEnd: 1100,
        reverbAmt: 0.65
      });
    });
  }

  public playWaveClear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 3 ? 0.45 : 0.15, {
        wave: 'sawtooth',
        volume: 0.14,
        delaySec: idx * 0.085,
        detune: 5,
        filterStart: 2900,
        filterEnd: 1300,
        reverbAmt: 0.55
      });
    });
  }

  public playBossDefeat(): void {
    this.duckBgm(2.0);
    this.playExplosion('boss');
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 4 ? 0.72 : 0.22, {
        wave: 'sawtooth',
        volume: 0.17,
        delaySec: 0.12 + idx * 0.1,
        detune: 7,
        filterStart: 3600,
        filterEnd: 1500,
        reverbAmt: 0.7
      });
    });
  }

  public playSectorWarp(): void {
    this.duckBgm(2.4);
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime + 0.2;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, start);
      osc.frequency.exponentialRampToValueAtTime(1320, start + 2.1);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, start);
      filter.frequency.exponentialRampToValueAtTime(5200, start + 2.1);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 2.4);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      gain.connect(rev);
      osc.start(start);
      osc.stop(start + 2.45);
      this.playFilteredNoise(ctx, start, 2.1, 320, 4200, 0.16, 'bandpass', 1.1, 0.65);
    } catch {
      // Ignore audio errors
    }
    this.playSynthNote(523.25, 0.34, { wave: 'sawtooth', volume: 0.15, delaySec: 0.65, detune: 6, reverbAmt: 0.65 });
    this.playSynthNote(783.99, 0.38, { wave: 'sawtooth', volume: 0.16, delaySec: 1.1, detune: 6, reverbAmt: 0.7 });
    this.playSynthNote(1046.5, 0.65, { wave: 'sawtooth', volume: 0.18, delaySec: 1.6, detune: 7, reverbAmt: 0.75 });
  }

  public playPhaseShift(): void {
    this.playSynthNote(293.66, 0.2, { wave: 'sawtooth', volume: 0.16, delaySec: 0, detune: 7, reverbAmt: 0.5 });
    this.playSynthNote(440, 0.22, { wave: 'sawtooth', volume: 0.17, delaySec: 0.14, detune: 7, reverbAmt: 0.55 });
    this.playSynthNote(587.33, 0.38, { wave: 'sawtooth', volume: 0.19, delaySec: 0.28, detune: 7, reverbAmt: 0.65 });
  }

  public playOverclock(): void {
    const notes = [587.33, 880, 1174.66, 1760];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 3 ? 0.42 : 0.14, {
        wave: 'triangle',
        volume: 0.16,
        delaySec: idx * 0.075,
        detune: 5,
        reverbAmt: 0.55
      });
    });
  }

  public playSniperLock(): void {
    this.playSynthNote(1280, 0.06, { wave: 'sine', volume: 0.12, reverbAmt: 0.25, attack: 0.003 });
    this.playSynthNote(1720, 0.08, { wave: 'sine', volume: 0.14, delaySec: 0.075, reverbAmt: 0.35, attack: 0.003 });
  }

  public playUfoAppear(): void {
    this.playSynthNote(880, 0.12, { wave: 'sine', volume: 0.14, delaySec: 0, reverbAmt: 0.5 });
    this.playSynthNote(1108.73, 0.12, { wave: 'sine', volume: 0.14, delaySec: 0.09, reverbAmt: 0.5 });
    this.playSynthNote(1318.51, 0.22, { wave: 'triangle', volume: 0.16, delaySec: 0.18, reverbAmt: 0.6 });
  }

  public playMerge(): void {
    const notes = [440, 659.25, 880, 1318.51];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 3 ? 0.46 : 0.16, {
        wave: 'sawtooth',
        volume: 0.15,
        delaySec: idx * 0.08,
        detune: 6,
        filterStart: 3400,
        filterEnd: 1500,
        reverbAmt: 0.6
      });
    });
  }

  public playDefenseBreach(): void {
    this.duckBgm(1.6);
    this.playExplosion('medium');
    this.playSynthNote(185, 0.32, { wave: 'sawtooth', volume: 0.2, delaySec: 0, detune: 9, filterStart: 1400, filterEnd: 320, reverbAmt: 0.5 });
    this.playSynthNote(130.81, 0.45, { wave: 'sawtooth', volume: 0.22, delaySec: 0.22, detune: 9, filterStart: 1100, filterEnd: 240, reverbAmt: 0.55 });
  }

  public playAdvanceThrust(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime + 0.35;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, start);
      osc.frequency.exponentialRampToValueAtTime(780, start + 1.3);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, start);
      filter.frequency.exponentialRampToValueAtTime(3200, start + 1.3);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.5);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      gain.connect(rev);
      osc.start(start);
      osc.stop(start + 1.55);
      this.playFilteredNoise(ctx, start, 1.35, 360, 2800, 0.14, 'bandpass', 1.0, 0.45);
    } catch {
      // Ignore audio errors
    }
  }

  public playRetreatEscape(): void {
    for (let i = 0; i < 4; i++) {
      this.playSynthNote(520, 0.11, { wave: 'sawtooth', volume: 0.14, delaySec: 0.06 + i * 0.3, filterStart: 2200, filterEnd: 800, reverbAmt: 0.3 });
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, ctx.currentTime + 1.35, 1.0, 1800, 260, 0.18, 'bandpass', 1.1, 0.45);
  }

  public playBossWarning(): void {
    this.duckBgm(1.8);
    for (let i = 0; i < 3; i++) {
      const base = i * 0.42;
      this.playSynthNote(587.33, 0.18, { wave: 'sawtooth', volume: 0.18, delaySec: base, detune: 8, filterStart: 2600, filterEnd: 900, reverbAmt: 0.55 });
      this.playSynthNote(415.3, 0.2, { wave: 'sawtooth', volume: 0.18, delaySec: base + 0.18, detune: 8, filterStart: 2100, filterEnd: 700, reverbAmt: 0.55 });
    }
  }

  public playGlitchWarning(): void {
    this.duckBgm(1.2);
    const freqs = [920, 260, 1240, 180, 1080, 310];
    freqs.forEach((f, idx) => {
      this.playSynthNote(f, 0.06, {
        wave: 'sawtooth',
        volume: 0.14,
        delaySec: idx * 0.055,
        filterStart: 4200,
        filterEnd: 1200,
        reverbAmt: 0.3,
        attack: 0.002
      });
    });
  }

  public playEmpPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, start);
      osc.frequency.exponentialRampToValueAtTime(52, start + 0.52);
      gain.gain.setValueAtTime(0.28, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.56);
      osc.connect(gain);
      gain.connect(out);
      gain.connect(rev);
      osc.start(start);
      osc.stop(start + 0.58);
      this.playFilteredNoise(ctx, start, 0.42, 4600, 320, 0.16, 'bandpass', 1.8, 0.55);
    } catch {
      // Ignore audio errors
    }
  }

  public playMissileLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    this.playFilteredNoise(ctx, start, 0.18, 2800, 750, 0.13, 'bandpass', 1.3, 0.25);
    this.playSynthNote(360, 0.14, { wave: 'triangle', volume: 0.1, filterStart: 1800, filterEnd: 600, reverbAmt: 0.2 });
  }

  public playAchievementFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 4 ? 0.58 : 0.15, {
        wave: 'sawtooth',
        volume: 0.16,
        delaySec: idx * 0.08,
        detune: 6,
        filterStart: 3600,
        filterEnd: 1600,
        reverbAmt: 0.65
      });
    });
  }

  public playSupplyEvent(): void {
    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 2 ? 0.36 : 0.16, {
        wave: 'triangle',
        volume: 0.16,
        delaySec: idx * 0.09,
        detune: 5,
        reverbAmt: 0.55
      });
    });
  }

  public playLaunchWarp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const { out, rev } = this.ensureSfxBus(ctx);
      const start = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, start);
      osc.frequency.exponentialRampToValueAtTime(1080, start + 0.45);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, start);
      filter.frequency.exponentialRampToValueAtTime(4800, start + 0.45);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.52);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      gain.connect(rev);
      osc.start(start);
      osc.stop(start + 0.55);
      this.playFilteredNoise(ctx, start, 0.46, 480, 3800, 0.16, 'bandpass', 1.1, 0.55);
    } catch {
      // Ignore audio errors
    }
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      this.playSynthNote(f, idx === 3 ? 0.42 : 0.12, {
        wave: 'sawtooth',
        volume: 0.14,
        delaySec: 0.06 + idx * 0.065,
        detune: 5,
        reverbAmt: 0.55
      });
    });
  }
}
