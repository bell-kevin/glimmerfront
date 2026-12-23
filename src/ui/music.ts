// Three short original tunes, played with the Web Audio API so there are no
// sound files: a calm one for the title, one for the waves, and a faster one
// while a guardian is on the field.

export type Song = 'title' | 'field' | 'guardian';

export interface SongDef {
  bpm: number;
  /** One chord per bar: its root as a MIDI note, and whether it is minor. */
  chords: [number, boolean][];
  drums: boolean;
  /** The lead line: eight 8th notes per bar, as steps up the chord's scale (null rests). */
  lead: (number | null)[][];
}

export const SONGS: Record<Song, SongDef> = {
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

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** The notes of one 8th-note step of a song, as MIDI numbers. */
export function notesAt(def: SongDef, index: number) {
  const bar = Math.floor(index / 8) % def.chords.length;
  const beat = index % 8;
  const [root, minor] = def.chords[bar];
  const scale = minor ? MINOR : MAJOR;
  const third = root + (minor ? 3 : 4);
  const fifth = root + 7;
  const step = def.lead[bar % def.lead.length][beat];
  return {
    bass: (beat % 2 === 0 ? root : beat === 7 ? fifth : root + 12) - 12,
    arp: [root + 12, third + 12, fifth + 12, third + 12][beat % 4],
    lead: step === null ? null : root + 12 + scale[step % scale.length],
    kick: def.drums && (beat === 0 || beat === 4),
    snare: def.drums && (beat === 2 || beat === 6),
    hat: def.drums,
  };
}

export class Music {
  private readonly ctx: AudioContext;
  private readonly bus: GainNode;
  private readonly noise: AudioBuffer;
  private song: Song | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private index = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.22;
    this.bus.connect(ctx.destination);
    const length = Math.floor(ctx.sampleRate / 2);
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Starts a tune (from its beginning) or stops with null. Same tune: no change. */
  play(song: Song | null): void {
    if (song === this.song) return;
    clearInterval(this.timer);
    this.timer = undefined;
    this.song = song;
    if (!song) return;
    this.index = 0;
    this.next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  private schedule(): void {
    const { ctx, song } = this;
    if (!song || ctx.state !== 'running') return;
    const def = SONGS[song];
    const eighth = 60 / def.bpm / 2;
    // Catch up after a pause rather than playing a burst of old notes.
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.15) {
      const n = notesAt(def, this.index);
      const t = this.next;
      this.tone(midiHz(n.bass), t, eighth * 0.9, 'triangle', 0.32, 900);
      this.tone(midiHz(n.arp), t, eighth * 0.6, 'square', 0.045, 2400);
      if (n.lead !== null) this.tone(midiHz(n.lead), t, eighth * 1.4, 'sawtooth', 0.07, 3200);
      if (n.kick) this.tone(150, t, 0.18, 'sine', 0.5, 800, 45);
      if (n.snare) this.hiss(t, 0.12, 0.12, 'bandpass', 5000, 1500);
      if (n.hat) this.hiss(t, 0.04, this.index % 2 ? 0.05 : 0.08, 'highpass', 9000, 7000);
      this.index++;
      this.next += eighth;
    }
  }

  private tone(freq: number, t: number, length: number, type: OscillatorType, volume: number, cutoff: number, slideTo?: number): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(filter).connect(gain).connect(this.bus);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  private hiss(t: number, length: number, volume: number, type: BiquadFilterType, from: number, to: number): void {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(gain).connect(this.bus);
    src.start(t, Math.random() * 0.2);
    src.stop(t + length + 0.05);
  }
}
