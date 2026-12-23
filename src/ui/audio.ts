import type { GameEvent } from '../game/types';
import { Music, type Song } from './music';

export class ArcadeAudio {
  private context?: AudioContext;
  private last = new Map<string, number>();
  private music?: Music;

  enable(): void {
    try {
      this.context ??= new AudioContext();
      this.music ??= new Music(this.context);
      void this.context.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
  }

  /** Plays a tune, or stops the music with null. Waits for enable(). */
  song(song: Song | null): void {
    this.music?.play(song);
  }

  play(events: GameEvent[]): void {
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return;
    const tones: Partial<Record<GameEvent['type'], [number, number, number, number]>> = {
      shoot: [460, 320, 0.055, 0.016],
      explode: [120, 55, 0.14, 0.09],
      gem: [720, 910, 0.06, 0.045],
      pickup: [540, 940, 0.15, 0.07],
      shieldBreak: [600, 160, 0.18, 0.07],
      nova: [180, 60, 0.37, 0.12],
      playerHit: [280, 70, 0.24, 0.1],
      bossWarning: [370, 230, 0.45, 0.10],
      bossDown: [370, 730, 0.35, 0.10],
      extraLife: [500, 1000, 0.20, 0.08],
    };
    for (const { type } of events) {
      const tone = tones[type];
      if (!tone || ctx.currentTime - (this.last.get(type) ?? -Infinity) < 0.05) continue;
      const [f1, f2, length, volume] = tone;
      const t = ctx.currentTime;
      this.last.set(type, t);
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type === 'explode' ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(f1, t);
      oscillator.frequency.exponentialRampToValueAtTime(f2, t + length);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(t);
      oscillator.stop(t + length);
    }
  }
}
