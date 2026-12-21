// Helpers that add drones and enemy shots to the world. Shared by the world
// and the bosses.

import { KINDS, enemyHp, place } from './enemies.ts';
import type { Bullet, EnemyKind, Game, Pattern } from './types.ts';

const SHOT_RADIUS: Record<Bullet['kind'], number> = {
  bolt: 3,
  echo: 2.5,
  orb: 5,
  shard: 4,
  ring: 4.5,
};

export function spawnEnemy(game: Game, kind: EnemyKind, pattern: Pattern): void {
  const stats = KINDS[kind];
  const hp = enemyHp(kind, game.wave);
  const at = place(pattern, 0);
  game.enemies.push({
    id: game.nextId++,
    kind,
    pattern,
    x: at.x,
    y: at.y,
    r: stats.r,
    hp,
    maxHp: hp,
    t: 0,
    fireTimer: 1 + (game.nextId % 7) * 0.17,
    flash: 0,
    aimX: pattern.type === 'lance' ? pattern.x : at.x,
    stage: 0,
    dashY: 0,
    score: stats.score,
    dead: false,
  });
}

/** Fires one enemy shot from (x, y) at `angle` radians (0 is straight down). */
export function fireEnemy(game: Game, x: number, y: number, angle: number, speed: number, kind: Bullet['kind']): void {
  game.enemyShots.push({
    x,
    y,
    vx: Math.sin(angle) * speed,
    vy: Math.cos(angle) * speed,
    r: SHOT_RADIUS[kind],
    dmg: 1,
    kind,
    dead: false,
  });
}

/** The angle from (x, y) toward the player, in the same sense as fireEnemy. */
export function aimAt(game: Game, x: number, y: number): number {
  return Math.atan2(game.player.x - x, game.player.y - y);
}

export function firePlayer(game: Game, x: number, y: number, angle: number, kind: 'bolt' | 'echo', dmg: number): void {
  const speed = 760;
  game.shots.push({
    x,
    y,
    vx: Math.sin(angle) * speed,
    vy: -Math.cos(angle) * speed,
    r: SHOT_RADIUS[kind],
    dmg,
    kind,
    dead: false,
  });
}
