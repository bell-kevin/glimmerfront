// Every sound and every note of music is made here with the Web Audio API,
// so there are no sound files. The tunes are original, written for this game.

type Song = 'title' | 'field' | 'guardian';

interface SongDef {
  bpm: number;
  /** One chord per bar: root MIDI note and whether it's minor. */
  chords: [number, boolean][];
  drums: boolean;
  /** Lead line, eight 8th notes per bar, as steps in the chord's scale (null = rest). */
  lead: (number | null)[][];
}

const SONGS: Record<Song, SongDef> = {
  title: {
    bpm: 92,
    chords: [[57, true], [53, false], [50, true], [52, false]],
    drums: false,
    lead: [
      [4, null, 3, null, 2, null, null, null],
      [2, null, 1, null, 0, null, null, null],
      [0, null, 2, null, 4, null, 3, null],
      [2, null, null, null, 1, null, null, null],
    ],
  },
  field: {
    bpm: 118,
    chords: [[57, true], [53, false], [48, false], [52, false], [57, true], [50, true], [53, false], [52, false]],
    drums: true,
    lead: [
      [0, null, 2, 4, null, 4, 3, 2],
      [2, null, 1, null, 0, 1, 2, null],
      [4, null, 4, 5, 4, null, 2, null],
      [3, 2, 1, null, 3, null, null, null],
      [0, 2, 4, 6, null, 5, 4, null],
      [2, null, 4, null, 3, 2, 1, null],
      [0, 1, 2, null, 4, null, 2, null],
      [5, null, 4, null, 3, null, null, null],
    ],
  },
  guardian: {
    bpm: 136,
    chords: [[50, true], [46, false], [43, true], [45, false]],
    drums: true,
    lead: [
      [0, 0, 2, 0, 4, 0, 2, 3],
      [4, null, 3, null, 2, 1, 0, null],
      [0, 2, 4, 2, 5, 4, 2, null],
      [6, 5, 4, null, 3, null, 2, null],
    ],
  },
};

const MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private song: Song | null = null;
  private wanted: Song | null = null;
  private timer = 0;
  private nextTime = 0;
  private stepIndex = 0;
  private last = new Map<string, number>();
  musicOn = true;
  soundsOn = true;

  /** Must be called from a tap or key press, or browsers keep audio muted. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(comp);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? 0.32 : 0;
      this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.soundsOn ? 0.7 : 0;
      this.sfxBus.connect(this.master);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wanted && !this.song) this.play(this.wanted);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.05);
  }

  setSounds(on: boolean): void {
    this.soundsOn = on;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.7 : 0, this.ctx.currentTime, 0.05);
  }

  /** Quiets everything while the game is paused or hidden. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  // ---------- Music ----------

  play(song: Song | null): void {
    this.wanted = song;
    if (!this.ctx || song === this.song) return;
    window.clearInterval(this.timer);
    this.song = song;
    if (!song) return;
    this.stepIndex = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule(): void {
    const ctx = this.ctx;
    const song = this.song;
    if (!ctx || !song || ctx.state !== 'running') return;
    const def = SONGS[song];
    const eighth = 60 / def.bpm / 2;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this.playStep(def, this.stepIndex, this.nextTime, eighth);
      this.stepIndex++;
      this.nextTime += eighth;
    }
  }

  private playStep(def: SongDef, i: number, t: number, eighth: number): void {
    const bar = Math.floor(i / 8) % def.chords.length;
    const beat = i % 8;
    const [root, minor] = def.chords[bar];
    const scale = minor ? MINOR : MAJOR;
    const third = root + (minor ? 3 : 4);
    const fifth = root + 7;

    // Bass: root on the beat, fifth on the off-beats.
    const bassNote = (beat % 2 === 0 ? root : beat === 7 ? fifth : root + 12) - 12;
    this.tone(midiHz(bassNote), t, eighth * 0.9, 'triangle', 0.32, this.musicBus, 900);

    // A soft arpeggio of the chord.
    const arp = [root + 12, third + 12, fifth + 12, third + 12][beat % 4];
    this.tone(midiHz(arp), t, eighth * 0.6, 'square', 0.045, this.musicBus, 2400);

    // The lead line.
    const step = def.lead[bar % def.lead.length][beat];
    if (step !== null) {
      const note = root + 12 + scale[step % scale.length];
      this.tone(midiHz(note), t, eighth * 1.4, 'sawtooth', 0.07, this.musicBus, 3200, 0.004);
    }

    if (def.drums) {
      if (beat === 0 || beat === 4) this.kick(t);
      if (beat === 2 || beat === 6) this.snare(t, 0.12);
      this.hat(t, beat % 2 ? 0.05 : 0.08);
    }
  }

  // ---------- Building blocks ----------

  private tone(
    freq: number,
    t: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    bus: GainNode,
    cutoff = 4000,
    attack = 0.005,
    slideTo?: number,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter).connect(gain).connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noiseBurst(t: number, dur: number, vol: number, bus: GainNode, from: number, to: number, type: BiquadFilterType = 'lowpass'): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  private kick(t: number): void {
    this.tone(150, t, 0.18, 'sine', 0.5, this.musicBus, 800, 0.002, 45);
  }

  private snare(t: number, vol: number): void {
    this.noiseBurst(t, 0.12, vol, this.musicBus, 5000, 1500, 'bandpass');
  }

  private hat(t: number, vol: number): void {
    this.noiseBurst(t, 0.04, vol, this.musicBus, 9000, 7000, 'highpass');
  }

  /** Skips a sound if the same one played very recently (rapid fire, gems). */
  private gate(name: string, gap: number): boolean {
    if (!this.ctx || !this.soundsOn) return false;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < gap) return false;
    this.last.set(name, now);
    return true;
  }

  // ---------- Sound effects ----------

  shoot(): void {
    if (!this.gate('shoot', 0.07)) return;
    const t = this.ctx!.currentTime;
    this.tone(1400, t, 0.06, 'square', 0.035, this.sfxBus, 5000, 0.002, 700);
  }

  enemyShot(): void {
    if (!this.gate('enemyShot', 0.1)) return;
    const t = this.ctx!.currentTime;
    this.tone(420, t, 0.08, 'triangle', 0.05, this.sfxBus, 2000, 0.002, 260);
  }

  hit(): void {
    if (!this.gate('hit', 0.04)) return;
    this.noiseBurst(this.ctx!.currentTime, 0.04, 0.12, this.sfxBus, 6000, 3000, 'highpass');
  }

  explode(size: number): void {
    if (!this.gate(size >= 20 ? 'boom' : 'pop', 0.05)) return;
    const t = this.ctx!.currentTime;
    const big = size >= 20;
    this.noiseBurst(t, big ? 0.6 : 0.25, big ? 0.5 : 0.28, this.sfxBus, big ? 2600 : 3500, 120);
    this.tone(big ? 110 : 220, t, big ? 0.4 : 0.15, 'sine', big ? 0.4 : 0.18, this.sfxBus, 600, 0.002, 40);
  }

  bigBoom(): void {
    if (!this.gate('bigBoom', 0.2)) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(t, 1.6, 0.7, this.sfxBus, 3000, 60);
    this.tone(90, t, 1.2, 'sine', 0.6, this.sfxBus, 400, 0.005, 30);
  }

  gem(multiplier: number): void {
    if (!this.gate('gem', 0.035)) return;
    const t = this.ctx!.currentTime;
    this.tone(midiHz(84 + Math.min(12, multiplier * 1.5)), t, 0.07, 'sine', 0.06, this.sfxBus, 8000, 0.002);
  }

  pickup(): void {
    if (!this.gate('pickup', 0.05)) return;
    const t = this.ctx!.currentTime;
    [72, 76, 79, 84].forEach((n, i) => this.tone(midiHz(n), t + i * 0.05, 0.12, 'triangle', 0.14, this.sfxBus, 6000));
  }

  shieldBreak(): void {
    const t = this.ctx?.currentTime;
    if (t === undefined || !this.soundsOn) return;
    this.tone(900, t, 0.3, 'square', 0.12, this.sfxBus, 3000, 0.002, 200);
    this.noiseBurst(t, 0.25, 0.2, this.sfxBus, 7000, 1500, 'highpass');
  }

  playerHit(): void {
    if (!this.gate('playerHit', 0.3)) return;
    const t = this.ctx!.currentTime;
    this.tone(600, t, 0.7, 'sawtooth', 0.25, this.sfxBus, 2000, 0.003, 60);
    this.noiseBurst(t, 0.9, 0.5, this.sfxBus, 3000, 80);
  }

  nova(): void {
    if (!this.gate('nova', 0.2)) return;
    const t = this.ctx!.currentTime;
    this.noiseBurst(t, 0.9, 0.45, this.sfxBus, 300, 6000, 'bandpass');
    this.tone(60, t, 1, 'sine', 0.55, this.sfxBus, 400, 0.01, 30);
    this.tone(midiHz(84), t, 0.5, 'triangle', 0.12, this.sfxBus, 8000, 0.01, midiHz(96));
  }

  extraLife(): void {
    if (!this.gate('extraLife', 0.5)) return;
    const t = this.ctx!.currentTime;
    [69, 73, 76, 81, 85].forEach((n, i) => this.tone(midiHz(n), t + i * 0.08, 0.2, 'square', 0.08, this.sfxBus, 5000));
  }

  waveStart(): void {
    if (!this.gate('wave', 0.5)) return;
    const t = this.ctx!.currentTime;
    this.tone(midiHz(76), t, 0.4, 'triangle', 0.12, this.sfxBus, 6000, 0.01);
    this.tone(midiHz(83), t + 0.12, 0.5, 'triangle', 0.12, this.sfxBus, 6000, 0.01);
  }

  bossWarning(): void {
    if (!this.gate('warning', 1)) return;
    const t = this.ctx!.currentTime;
    for (let i = 0; i < 3; i++) {
      this.tone(330, t + i * 0.5, 0.24, 'sawtooth', 0.12, this.sfxBus, 1800, 0.01);
      this.tone(247, t + i * 0.5 + 0.25, 0.24, 'sawtooth', 0.12, this.sfxBus, 1800, 0.01);
    }
  }

  beamWarn(): void {
    if (!this.gate('beam', 0.3)) return;
    const t = this.ctx!.currentTime;
    this.tone(300, t, 1.1, 'sine', 0.08, this.sfxBus, 3000, 0.05, 1200);
  }

  gameOver(): void {
    if (!this.ctx || !this.soundsOn) return;
    const t = this.ctx.currentTime;
    [69, 65, 62, 57].forEach((n, i) => this.tone(midiHz(n), t + i * 0.22, 0.5, 'triangle', 0.16, this.sfxBus, 3000, 0.01));
  }

  ui(): void {
    if (!this.gate('ui', 0.05)) return;
    this.tone(midiHz(88), this.ctx!.currentTime, 0.05, 'sine', 0.06, this.sfxBus, 8000, 0.002);
  }
}
