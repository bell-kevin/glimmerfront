// The three guardians of the Hush. One arrives every fifth wave, in turn:
// Hollow Bloom (spirals and rings of petals), Tidecutter (aimed fans and
// sweeping beams) and Twin Heart (two orbiting eyes and a brood of motes).
// After all three, they come round again, tougher.

import { difficulty } from './enemies.ts';
import type { Rng } from './rng.ts';
import { aimAt, fireEnemy, spawnEnemy } from './spawn.ts';
import { BOSS_EVERY } from './waves.ts';
import { FIELD_W, type Boss, type BossKind, type Game } from './types.ts';

const ORDER: BossKind[] = ['bloom', 'tidecutter', 'twinheart'];

export const BOSS_NAMES: Record<BossKind, string> = {
  bloom: 'Hollow Bloom',
  tidecutter: 'Tidecutter',
  twinheart: 'Twin Heart',
};

const BASE_HP: Record<BossKind, number> = { bloom: 240, tidecutter: 300, twinheart: 360 };

export const BOSS_HOME_Y = 125;
const ENTRY_TIME = 2.6;

/** Which guardian a boss wave brings, and how many times round it is. */
export function bossFor(wave: number): { kind: BossKind; tier: number; loop: number } {
  const tier = Math.max(1, Math.floor(wave / BOSS_EVERY));
  return { kind: ORDER[(tier - 1) % ORDER.length], tier, loop: Math.floor((tier - 1) / ORDER.length) };
}

export function createBoss(wave: number): Boss {
  const { kind, tier, loop } = bossFor(wave);
  const hp = Math.round(BASE_HP[kind] * (1 + 0.6 * loop));
  return {
    kind,
    name: BOSS_NAMES[kind],
    tier,
    x: FIELD_W / 2,
    y: -90,
    r: kind === 'tidecutter' ? 30 : 34,
    hp,
    maxHp: hp,
    t: 0,
    phase: 0,
    attack: '',
    attackLeft: 0,
    subTimer: 0,
    ticks: 0,
    attackIndex: 0,
    rest: 1,
    spin: 0,
    flash: 0,
    beams: [],
    orbit: 0,
    dead: false,
  };
}

export function bossScore(boss: Boss): number {
  return 4000 + 2000 * boss.tier;
}

/** Where Twin Heart's eyes are. */
export function eyePositions(boss: Boss): [number, number][] {
  const dx = Math.cos(boss.orbit) * 72;
  const dy = Math.sin(boss.orbit) * 26;
  return [
    [boss.x + dx, boss.y + dy],
    [boss.x - dx, boss.y - dy],
  ];
}

interface Attack {
  duration: number;
  every: (phase: number) => number;
  fire: (game: Game, boss: Boss, rng: Rng) => void;
}

const fan = (game: Game, x: number, y: number, count: number, spread: number, speed: number) => {
  const mid = aimAt(game, x, y);
  for (let i = 0; i < count; i++) {
    fireEnemy(game, x, y, mid + (i - (count - 1) / 2) * spread, speed, 'shard');
  }
};

const ring = (game: Game, x: number, y: number, count: number, offset: number, speed: number) => {
  for (let i = 0; i < count; i++) {
    fireEnemy(game, x, y, offset + (i / count) * Math.PI * 2, speed, 'ring');
  }
};

const ATTACKS: Record<string, Attack> = {
  spiral: {
    duration: 3.2,
    every: () => 0.085,
    fire(game, boss) {
      const d = difficulty(game.wave);
      const arms = boss.phase >= 3 ? 3 : 2;
      const dir = boss.phase === 2 ? -1 : 1;
      for (let k = 0; k < arms; k++) {
        fireEnemy(game, boss.x, boss.y, boss.spin + (k / arms) * Math.PI * 2, 115 * d, 'orb');
      }
      boss.spin += 0.22 * dir;
    },
  },
  petals: {
    duration: 3,
    every: (phase) => (phase >= 2 ? 0.6 : 0.75),
    fire(game, boss) {
      const count = 13 + boss.phase * 3;
      const offset = boss.ticks % 2 ? Math.PI / count : 0;
      ring(game, boss.x, boss.y, count, offset, 100 * difficulty(game.wave));
    },
  },
  aimedFan: {
    duration: 2.2,
    every: () => 0.55,
    fire(game, boss) {
      fan(game, boss.x, boss.y + 10, boss.phase >= 3 ? 7 : 5, 0.17, 165 * difficulty(game.wave));
    },
  },
  beams: {
    duration: 2.6,
    every: () => 10,
    fire(game, boss, rng) {
      const count = 1 + boss.phase;
      const xs = [Math.min(FIELD_W - 20, Math.max(20, game.player.x))];
      let tries = 0;
      while (xs.length < count && tries++ < 40) {
        const x = rng.range(24, FIELD_W - 24);
        if (xs.every((o) => Math.abs(o - x) > 62)) xs.push(x);
      }
      for (const x of xs) boss.beams.push({ x, width: 30, warn: 1.15, live: 0.55 });
      game.events.push({ type: 'beamWarn' });
    },
  },
  rain: {
    duration: 2.6,
    every: () => 0.13,
    fire(game, boss, rng) {
      const sideX = boss.ticks % 2 ? boss.x - 34 : boss.x + 34;
      fireEnemy(game, sideX, boss.y + 8, rng.range(-0.55, 0.55), 145 * difficulty(game.wave), 'shard');
    },
  },
  eyes: {
    duration: 3,
    every: () => 0.3,
    fire(game, boss) {
      const [x, y] = eyePositions(boss)[boss.ticks % 2];
      const speed = 150 * difficulty(game.wave);
      const a = aimAt(game, x, y);
      if (boss.phase >= 3) {
        fireEnemy(game, x, y, a - 0.1, speed, 'orb');
        fireEnemy(game, x, y, a + 0.1, speed, 'orb');
      } else {
        fireEnemy(game, x, y, a, speed, 'orb');
      }
    },
  },
  rings: {
    duration: 2.5,
    every: () => 0.5,
    fire(game, boss) {
      boss.spin += 0.13;
      ring(game, boss.x, boss.y, 12 + 2 * boss.phase, boss.spin, 108 * difficulty(game.wave));
    },
  },
  brood: {
    duration: 1.25,
    every: () => 0.3,
    fire(game, boss) {
      spawnEnemy(game, 'mote', { type: 'arc', fromLeft: boss.ticks % 2 === 0, depth: 300, duration: 3.6 });
    },
  },
};

const CYCLES: Record<BossKind, string[][]> = {
  bloom: [['spiral', 'petals'], ['spiral', 'aimedFan', 'petals'], ['spiral', 'aimedFan', 'petals']],
  tidecutter: [['aimedFan', 'beams'], ['aimedFan', 'beams', 'rain'], ['beams', 'rain', 'aimedFan']],
  twinheart: [['eyes', 'rings'], ['eyes', 'rings', 'brood'], ['rings', 'eyes', 'brood']],
};

export function phaseFor(boss: Boss): number {
  const f = boss.hp / boss.maxHp;
  return f > 2 / 3 ? 1 : f > 1 / 3 ? 2 : 3;
}

/** Moves the boss, runs its attacks and its beams for one step. */
export function updateBoss(game: Game, boss: Boss, rng: Rng, dt: number): void {
  boss.t += dt;
  boss.flash = Math.max(0, boss.flash - dt);
  boss.orbit += dt * 1.6;

  for (const b of boss.beams) {
    if (b.warn > 0) b.warn -= dt;
    else b.live -= dt;
  }
  boss.beams = boss.beams.filter((b) => b.live > 0);

  if (boss.phase === 0) {
    const u = Math.min(1, boss.t / ENTRY_TIME);
    boss.y = -90 + (BOSS_HOME_Y + 90) * (1 - (1 - u) * (1 - u));
    if (u >= 1) {
      boss.phase = 1;
      boss.rest = 0.6;
      game.events.push({ type: 'bossPhase', phase: 1 });
    }
    return;
  }

  const moving = boss.t - ENTRY_TIME;
  const fast = boss.kind === 'tidecutter';
  boss.x = FIELD_W / 2 + Math.sin(moving * (fast ? 0.75 : 0.5)) * (fast ? 115 : 85);
  boss.y = BOSS_HOME_Y + Math.sin(moving * 0.7) * 12;

  const phase = phaseFor(boss);
  if (phase !== boss.phase) {
    boss.phase = phase;
    game.events.push({ type: 'bossPhase', phase });
  }

  if (!game.player.alive) return;

  if (boss.attackLeft > 0) {
    const attack = ATTACKS[boss.attack];
    boss.attackLeft -= dt;
    boss.subTimer -= dt;
    if (boss.subTimer <= 0) {
      attack.fire(game, boss, rng);
      boss.ticks++;
      boss.subTimer += attack.every(boss.phase);
    }
    if (boss.attackLeft <= 0) boss.rest = [0, 0.95, 0.75, 0.55][boss.phase];
    return;
  }

  boss.rest -= dt;
  if (boss.rest <= 0) {
    const cycle = CYCLES[boss.kind][boss.phase - 1];
    boss.attack = cycle[boss.attackIndex % cycle.length];
    boss.attackIndex++;
    boss.attackLeft = ATTACKS[boss.attack].duration;
    boss.subTimer = 0;
    boss.ticks = 0;
  }
}
