// A tiny seeded random number generator (mulberry32), so a game started from
// the same seed with the same inputs always plays out the same way.

export interface Rng {
  /** A number from 0 up to (not including) 1. */
  next(): number;
  /** A number from min up to max. */
  range(min: number, max: number): number;
  /** A whole number from 0 to n - 1. */
  int(n: number): number;
  /** True with the given chance (0 to 1). */
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
  state(): number;
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
    state: () => s,
  };
}

/** A fresh seed for a new game. */
export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}
