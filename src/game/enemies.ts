// The Hush: the six kinds of crystal drone, how tough they are, and how each
// movement pattern places a drone at a given moment after it appears.

import { FIELD_H, FIELD_W, type EnemyKind, type Pattern } from './types.ts';

export interface KindStats {
  /** Collision radius in playfield units. */
  r: number;
  hp: number;
  score: number;
  /** Lumen gems left behind. */
  gems: number;
  /** Chance of dropping a power-up. */
  drop: number;
  /** The first wave this kind can appear in. */
  firstWave: number;
}

export const KINDS: Record<EnemyKind, KindStats> = {
  mote: { r: 9, hp: 1, score: 50, gems: 1, drop: 0.02, firstWave: 1 },
  spindle: { r: 12, hp: 3, score: 120, gems: 2, drop: 0.06, firstWave: 2 },
  lancer: { r: 11, hp: 4, score: 180, gems: 2, drop: 0.07, firstWave: 3 },
  splitter: { r: 14, hp: 5, score: 200, gems: 3, drop: 0.08, firstWave: 4 },
  weaver: { r: 15, hp: 7, score: 260, gems: 4, drop: 0.15, firstWave: 6 },
  bulwark: { r: 22, hp: 18, score: 600, gems: 8, drop: 0.5, firstWave: 7 },
};

/** Drones get a little tougher every wave. */
export function enemyHp(kind: EnemyKind, wave: number): number {
  return Math.max(1, Math.round(KINDS[kind].hp * (1 + 0.06 * (wave - 1))));
}

/** Shots get faster and more frequent as the waves climb, up to a cap. */
export function difficulty(wave: number): number {
  return Math.min(1.8, 1 + 0.045 * (wave - 1));
}

const easeOut = (u: number) => 1 - (1 - u) * (1 - u);

export interface Placement {
  x: number;
  y: number;
  /** True once the drone has left the playfield for good. */
  gone: boolean;
}

const OFF = 40;

/**
 * Where a drone following `p` is, `t` seconds after it appeared. Lancers only
 * use this for their entry; their warning and dash are run by the world.
 */
export function place(p: Pattern, t: number): Placement {
  switch (p.type) {
    case 'dive': {
      const y = -20 + p.speed * t;
      return { x: p.x + Math.sin(t * 2.1) * p.wobble, y, gone: y > FIELD_H + OFF };
    }
    case 'sweep': {
      const d = p.speed * t;
      const x = p.fromLeft ? -20 + d : FIELD_W + 20 - d;
      return { x, y: p.y + Math.sin(t * 2.2) * p.wave, gone: d > FIELD_W + 60 };
    }
    case 'arc': {
      // A swoop: in from one top corner, down to `depth`, out the other side.
      const u = t / p.duration;
      const x0 = p.fromLeft ? -20 : FIELD_W + 20;
      const x2 = p.fromLeft ? FIELD_W + 20 : -20;
      const x1 = FIELD_W / 2;
      const y0 = -20;
      const y1 = p.depth * 2 + 20;
      const a = (1 - u) * (1 - u);
      const b = 2 * (1 - u) * u;
      const c = u * u;
      return { x: a * x0 + b * x1 + c * x2, y: a * y0 + b * y1 + c * y0, gone: u >= 1 };
    }
    case 'hover':
    case 'lance': {
      const enter = 1.2;
      if (t < enter) {
        const u = easeOut(t / enter);
        return { x: p.x, y: -30 + (p.y + 30) * u, gone: false };
      }
      if (p.type === 'lance') return { x: p.x, y: p.y, gone: false };
      const held = t - enter;
      if (held < p.stay) {
        return { x: p.x + Math.sin(held * 1.3) * 18, y: p.y + Math.sin(held * 0.9) * 8, gone: false };
      }
      const leave = held - p.stay;
      const x = p.x + Math.sin(p.stay * 1.3) * 18;
      const y0 = p.y + Math.sin(p.stay * 0.9) * 8;
      if (p.exitDown) {
        const y = y0 + 90 * leave + 60 * leave * leave;
        return { x, y, gone: y > FIELD_H + OFF };
      }
      const y = y0 - 80 * leave - 40 * leave * leave;
      return { x, y, gone: y < -OFF };
    }
    case 'drift': {
      const x = p.x + p.vx * t;
      const y = p.y + p.vy * t;
      const gone = (t > 0.5 && (x < -OFF || x > FIELD_W + OFF)) || y > FIELD_H + OFF || y < -OFF * 2;
      return { x, y, gone };
    }
  }
}
