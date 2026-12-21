// Builds the list of drones for each wave. Every fifth wave is a boss.
// Waves are made from a seeded random number generator, so a seed always
// gives the same waves, but each game feels different.

import { KINDS, difficulty } from './enemies.ts';
import type { Rng } from './rng.ts';
import { FIELD_W, type EnemyKind, type Spawn } from './types.ts';

export const BOSS_EVERY = 5;

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % BOSS_EVERY === 0;
}

interface Group {
  name: string;
  kind: EnemyKind;
  cost: number;
  /** Roughly how long the group takes to arrive, in seconds. */
  length: number;
  make(rng: Rng, wave: number): Spawn[];
}

const side = (rng: Rng) => rng.chance(0.5);

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const GROUPS: Group[] = [
  {
    name: 'mote column',
    kind: 'mote',
    cost: 3,
    length: 2.4,
    make(rng, wave) {
      const n = 5 + Math.min(4, Math.floor(wave / 3));
      const x = rng.range(50, FIELD_W - 50);
      const wobble = rng.range(0, 26);
      const speed = 105 + wave * 3;
      return Array.from({ length: n }, (_, i) => ({
        at: i * 0.32,
        kind: 'mote' as const,
        pattern: { type: 'dive' as const, x, speed, wobble },
      }));
    },
  },
  {
    name: 'mote vee',
    kind: 'mote',
    cost: 3,
    length: 1.6,
    make(rng, wave) {
      const cx = rng.range(110, FIELD_W - 110);
      const speed = 95 + wave * 3;
      const spots = [0, -1, 1, -2, 2, -3, 3].slice(0, wave >= 4 ? 7 : 5);
      return spots.map((k) => ({
        at: Math.abs(k) * 0.22,
        kind: 'mote' as const,
        pattern: { type: 'dive' as const, x: cx + k * 26, speed, wobble: 0 },
      }));
    },
  },
  {
    name: 'mote swoop',
    kind: 'mote',
    cost: 4,
    length: 3,
    make(rng, wave) {
      const fromLeft = side(rng);
      const depth = rng.range(200, 330);
      const n = 6 + Math.min(3, Math.floor(wave / 4));
      const duration = Math.max(3.2, 4.6 - wave * 0.05);
      return Array.from({ length: n }, (_, i) => ({
        at: i * 0.26,
        kind: 'mote' as const,
        pattern: { type: 'arc' as const, fromLeft, depth, duration },
      }));
    },
  },
  {
    name: 'spindle sweep',
    kind: 'spindle',
    cost: 5,
    length: 2.5,
    make(rng, wave) {
      const fromLeft = side(rng);
      const y = rng.range(80, 210);
      const n = wave >= 8 ? 5 : 4;
      return Array.from({ length: n }, (_, i) => ({
        at: i * 0.55,
        kind: 'spindle' as const,
        pattern: { type: 'sweep' as const, fromLeft, y, speed: 72 + wave * 1.5, wave: 22 },
      }));
    },
  },
  {
    name: 'lancer trio',
    kind: 'lancer',
    cost: 5,
    length: 2,
    make(rng, wave) {
      const n = wave >= 9 ? 4 : wave >= 5 ? 3 : 2;
      const gap = (FIELD_W - 80) / Math.max(1, n - 1);
      const order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
      return order.map((slot, i) => ({
        at: i * 0.45,
        kind: 'lancer' as const,
        pattern: { type: 'lance' as const, x: 40 + slot * gap, y: rng.range(60, 120), wait: Math.max(0.55, 0.9 - wave * 0.02) },
      }));
    },
  },
  {
    name: 'splitter pair',
    kind: 'splitter',
    cost: 5,
    length: 2,
    make(rng, wave) {
      const x = rng.range(70, FIELD_W - 70);
      const speed = 55 + wave * 2;
      return [
        { at: 0, kind: 'splitter', pattern: { type: 'dive', x: x - 40, speed, wobble: 14 } },
        { at: 0.6, kind: 'splitter', pattern: { type: 'dive', x: x + 40, speed, wobble: 14 } },
      ];
    },
  },
  {
    name: 'weaver pair',
    kind: 'weaver',
    cost: 7,
    length: 4,
    make(rng) {
      const y = rng.range(90, 140);
      return [
        { at: 0, kind: 'weaver', pattern: { type: 'hover', x: 95, y, stay: 6.5, exitDown: false } },
        { at: 0.4, kind: 'weaver', pattern: { type: 'hover', x: FIELD_W - 95, y: y + 20, stay: 6.5, exitDown: false } },
      ];
    },
  },
  {
    name: 'bulwark',
    kind: 'bulwark',
    cost: 8,
    length: 5,
    make(rng) {
      return [
        {
          at: 0,
          kind: 'bulwark',
          pattern: { type: 'hover', x: rng.range(120, FIELD_W - 120), y: rng.range(110, 150), stay: 8, exitDown: false },
        },
      ];
    },
  },
  {
    name: 'mote crossfire',
    kind: 'mote',
    cost: 4,
    length: 2.2,
    make(rng, wave) {
      const n = 4;
      const speed = 90 + wave * 2;
      const out: Spawn[] = [];
      for (let i = 0; i < n; i++) {
        const y = rng.range(-10, 60);
        out.push({ at: i * 0.4, kind: 'mote', pattern: { type: 'drift', x: -16, y, vx: speed, vy: speed * 0.8 } });
        out.push({ at: i * 0.4 + 0.2, kind: 'mote', pattern: { type: 'drift', x: FIELD_W + 16, y, vx: -speed, vy: speed * 0.8 } });
      }
      return out;
    },
  },
];

export function groupsFor(wave: number): Group[] {
  return GROUPS.filter((g) => KINDS[g.kind].firstWave <= wave);
}

/** How many "threat points" of drones a wave holds. */
export function waveBudget(wave: number): number {
  return Math.round(10 + wave * 3.2);
}

/**
 * The drones of one wave, sorted by when they appear. Boss waves have only a
 * light escort; the boss itself is made separately.
 */
export function buildWave(wave: number, rng: Rng): Spawn[] {
  const spawns: Spawn[] = [];
  let cursor = 0.4;
  const add = (g: Group) => {
    for (const s of g.make(rng, wave)) spawns.push({ ...s, at: s.at + cursor });
    cursor += g.length * 0.65 + rng.range(0.7, 1.5) / difficulty(wave);
  };

  if (isBossWave(wave)) return [];

  if (wave === 1) {
    for (const name of ['mote column', 'mote swoop', 'mote vee', 'mote swoop', 'mote column']) {
      add(GROUPS.find((g) => g.name === name)!);
    }
  } else {
    const pool = groupsFor(wave);
    let budget = waveBudget(wave);
    // A kind's first wave always shows it off first.
    const fresh = pool.filter((g) => KINDS[g.kind].firstWave === wave);
    for (const g of fresh) {
      add(g);
      budget -= g.cost;
    }
    while (budget > 0) {
      const affordable = pool.filter((g) => g.cost <= budget + 2);
      const g = rng.pick(affordable.length ? affordable : pool);
      add(g);
      budget -= g.cost;
    }
  }
  spawns.sort((a, b) => a.at - b.at);
  return spawns;
}
