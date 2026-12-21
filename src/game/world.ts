// The heart of the game: one fixed step of the world. Moves the Kite, fires,
// runs the drones and bosses, checks every hit, and keeps score.

import { BOSS_NAMES, bossFor, bossScore, createBoss, updateBoss } from './boss.ts';
import { KINDS, difficulty, place } from './enemies.ts';
import { makeRng, type Rng } from './rng.ts';
import { aimAt, fireEnemy, firePlayer, spawnEnemy } from './spawn.ts';
import { buildWave, isBossWave } from './waves.ts';
import {
  FIELD_H,
  FIELD_W,
  STEP,
  type Enemy,
  type Game,
  type Input,
  type PickupKind,
  type Player,
} from './types.ts';

export const START_LIVES = 3;
export const MAX_LIVES = 6;
export const MAX_NOVAS = 5;
export const MAX_SPREAD = 4;
export const MAX_RAPID = 3;
export const MAX_ECHO = 2;
export const MAX_MULTIPLIER = 8;
export const FIRST_LIFE_AT = 40000;
export const LIFE_EVERY = 60000;
/** Gems in a row needed for each step up the multiplier. */
export const CHAIN_STEP = 20;
export const CHAIN_TIME = 3;

const KEY_SPEED = 235;
const TOUCH_SPEED = 950;
const FIRE_INTERVAL = [0.16, 0.13, 0.105, 0.085];
const INTERLUDE = 2.2;
const RESPAWN = 1.4;
const RESPAWN_SAFETY = 2.6;
const NOVA_DAMAGE = 24;

export const NO_INPUT: Input = { moveX: 0, moveY: 0, targetX: null, targetY: null, fire: false, nova: false };

function newPlayer(): Player {
  return {
    x: FIELD_W / 2,
    y: FIELD_H - 90,
    r: 4,
    alive: true,
    respawn: 0,
    invuln: 2,
    fireCooldown: 0,
    shotCount: 0,
    spread: 0,
    rapid: 0,
    echo: 0,
    shield: false,
    novas: 2,
    bank: 0,
  };
}

export function createGame(seed: number): Game {
  const game: Game = {
    seed,
    rngState: seed >>> 0,
    time: 0,
    status: 'playing',
    score: 0,
    lives: START_LIVES,
    wave: 0,
    interlude: 0,
    waveTime: 0,
    spawns: [],
    nextSpawn: 0,
    chain: 0,
    chainTimer: 0,
    multiplier: 1,
    nextLifeAt: FIRST_LIFE_AT,
    kills: 0,
    player: newPlayer(),
    enemies: [],
    boss: null,
    shots: [],
    enemyShots: [],
    pickups: [],
    gems: [],
    events: [],
    nextId: 1,
    overDelay: 0,
  };
  const rng = makeRng(game.rngState);
  startWave(game, 1, rng);
  game.rngState = rng.state();
  game.events = [];
  return game;
}

function startWave(game: Game, wave: number, rng: Rng): void {
  game.wave = wave;
  game.interlude = INTERLUDE;
  game.waveTime = 0;
  game.spawns = buildWave(wave, rng);
  game.nextSpawn = 0;
  const boss = isBossWave(wave);
  game.events.push({ type: 'waveStart', wave, boss });
  if (boss) game.events.push({ type: 'bossWarning', name: BOSS_NAMES[bossFor(wave).kind] });
}

/** Whether the current wave has nothing left to bring or to beat. */
export function waveCleared(game: Game): boolean {
  return (
    game.interlude <= 0 &&
    game.nextSpawn >= game.spawns.length &&
    game.enemies.length === 0 &&
    game.boss === null
  );
}

const offField = (x: number, y: number, m = 24) => x < -m || x > FIELD_W + m || y < -m * 2 || y > FIELD_H + m;

const near = (ax: number, ay: number, bx: number, by: number, r: number) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy < r * r;
};

/** Removes the entries marked dead without making a new array. */
function sweep<T extends { dead: boolean }>(items: T[]): void {
  let w = 0;
  for (let i = 0; i < items.length; i++) if (!items[i].dead) items[w++] = items[i];
  items.length = w;
}

function addScore(game: Game, points: number): void {
  game.score += points;
  while (game.score >= game.nextLifeAt) {
    game.nextLifeAt += LIFE_EVERY;
    if (game.lives < MAX_LIVES) {
      game.lives++;
      game.events.push({ type: 'extraLife' });
    }
  }
}

function dropGems(game: Game, x: number, y: number, count: number, rng: Rng, value = 10): void {
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const s = rng.range(30, 110);
    game.gems.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0, value, dead: false });
  }
}

/** Picks a power-up, leaning away from ones the Kite can't use any more. */
export function choosePickup(game: Game, rng: Rng): PickupKind {
  const p = game.player;
  const weights: [PickupKind, number][] = [
    ['spread', p.spread < MAX_SPREAD ? 3 : 0.5],
    ['rapid', p.rapid < MAX_RAPID ? 3 : 0.5],
    ['echo', p.echo < MAX_ECHO ? 2 : 0.3],
    ['shield', p.shield ? 0.3 : 2],
    ['nova', p.novas < MAX_NOVAS ? 2 : 0.3],
    ['life', game.wave >= 4 && game.lives < MAX_LIVES ? 0.3 : 0],
  ];
  let total = 0;
  for (const [, w] of weights) total += w;
  let roll = rng.range(0, total);
  for (const [kind, w] of weights) {
    roll -= w;
    if (roll < 0) return kind;
  }
  return 'spread';
}

function dropPickup(game: Game, x: number, y: number, kind: PickupKind): void {
  game.pickups.push({ kind, x: Math.min(FIELD_W - 20, Math.max(20, x)), y, vy: 55, t: 0, dead: false });
}

/** Points for a power-up the Kite already has at its best. */
export const SPARE_PICKUP_POINTS = 1000;

export function applyPickup(game: Game, kind: PickupKind): boolean {
  const p = game.player;
  let used = true;
  switch (kind) {
    case 'spread':
      if (p.spread < MAX_SPREAD) p.spread++;
      else used = false;
      break;
    case 'rapid':
      if (p.rapid < MAX_RAPID) p.rapid++;
      else used = false;
      break;
    case 'echo':
      if (p.echo < MAX_ECHO) p.echo++;
      else used = false;
      break;
    case 'shield':
      if (!p.shield) p.shield = true;
      else used = false;
      break;
    case 'nova':
      if (p.novas < MAX_NOVAS) p.novas++;
      else used = false;
      break;
    case 'life':
      if (game.lives < MAX_LIVES) game.lives++;
      else used = false;
      break;
  }
  if (!used) addScore(game, SPARE_PICKUP_POINTS * game.multiplier);
  return used;
}

function killEnemy(game: Game, e: Enemy, rng: Rng): void {
  e.dead = true;
  game.kills++;
  addScore(game, e.score * game.multiplier);
  const stats = KINDS[e.kind];
  game.events.push({ type: 'explode', x: e.x, y: e.y, size: e.r, kind: e.kind });
  dropGems(game, e.x, e.y, stats.gems, rng);
  if (rng.chance(stats.drop)) dropPickup(game, e.x, e.y, choosePickup(game, rng));
  if (e.kind === 'splitter') {
    for (const dir of [-1, 1]) {
      spawnEnemy(game, 'mote', { type: 'drift', x: e.x, y: e.y, vx: dir * 85, vy: 70 });
    }
  }
}

function damageEnemy(game: Game, e: Enemy, dmg: number, rng: Rng): void {
  if (e.dead) return;
  e.hp -= dmg;
  e.flash = 0.06;
  if (e.hp <= 0) killEnemy(game, e, rng);
  else game.events.push({ type: 'hit', x: e.x, y: e.y });
}

function damageBoss(game: Game, dmg: number, rng: Rng): void {
  const boss = game.boss;
  if (!boss || boss.dead || boss.phase === 0) return;
  boss.hp -= dmg;
  boss.flash = 0.05;
  if (boss.hp > 0) return;
  boss.dead = true;
  boss.beams = [];
  addScore(game, bossScore(boss) * game.multiplier);
  game.events.push({ type: 'bossDown', x: boss.x, y: boss.y, name: boss.name });
  game.events.push({ type: 'explode', x: boss.x, y: boss.y, size: 60, kind: 'boss' });
  // The guardian's light spills out as gems; its shots turn into gems too.
  dropGems(game, boss.x, boss.y, 30, rng);
  cashInShots(game, 5);
  dropPickup(game, boss.x - 40, boss.y, choosePickup(game, rng));
  dropPickup(game, boss.x + 40, boss.y, choosePickup(game, rng));
  dropPickup(game, boss.x, boss.y + 20, 'nova');
  game.boss = null;
}

/** Turns every enemy shot on screen into a small gem. */
function cashInShots(game: Game, value: number): void {
  for (const s of game.enemyShots) {
    if (!offField(s.x, s.y, 0)) game.gems.push({ x: s.x, y: s.y, vx: 0, vy: -20, t: 0, value, dead: false });
  }
  game.enemyShots.length = 0;
}

function hurtPlayer(game: Game): void {
  const p = game.player;
  if (!p.alive || p.invuln > 0) return;
  if (p.shield) {
    p.shield = false;
    p.invuln = 1.2;
    game.events.push({ type: 'shieldBreak', x: p.x, y: p.y });
    return;
  }
  p.alive = false;
  p.respawn = RESPAWN;
  game.lives--;
  game.chain = 0;
  game.chainTimer = 0;
  game.multiplier = 1;
  p.spread = Math.max(0, p.spread - 1);
  p.rapid = Math.max(0, p.rapid - 1);
  p.echo = Math.max(0, p.echo - 1);
  p.novas = Math.max(p.novas, 2);
  game.events.push({ type: 'playerHit', x: p.x, y: p.y });
  game.events.push({ type: 'explode', x: p.x, y: p.y, size: 16, kind: 'player' });
  game.enemyShots.length = 0;
  if (game.boss) game.boss.beams = [];
  if (game.lives <= 0) game.overDelay = 1.8;
}

function triggerNova(game: Game, rng: Rng): void {
  const p = game.player;
  if (!p.alive || p.novas <= 0) return;
  p.novas--;
  p.invuln = Math.max(p.invuln, 1);
  game.events.push({ type: 'nova', x: p.x, y: p.y });
  cashInShots(game, 5);
  if (game.boss) {
    game.boss.beams = [];
    damageBoss(game, NOVA_DAMAGE * 1.6, rng);
  }
  for (const e of game.enemies) {
    if (e.y > -10 && e.y < FIELD_H + 10) damageEnemy(game, e, NOVA_DAMAGE, rng);
  }
}

function movePlayer(game: Game, input: Input, dt: number): void {
  const p = game.player;
  const before = p.x;
  if (input.targetX !== null && input.targetY !== null) {
    const dx = input.targetX - p.x;
    const dy = input.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const max = TOUCH_SPEED * dt;
    if (dist <= max) {
      p.x = input.targetX;
      p.y = input.targetY;
    } else {
      p.x += (dx / dist) * max;
      p.y += (dy / dist) * max;
    }
  } else {
    let mx = input.moveX;
    let my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    p.x += mx * KEY_SPEED * dt;
    p.y += my * KEY_SPEED * dt;
  }
  p.x = Math.min(FIELD_W - 14, Math.max(14, p.x));
  p.y = Math.min(FIELD_H - 26, Math.max(70, p.y));
  const vx = (p.x - before) / dt;
  const want = Math.max(-1, Math.min(1, vx / 220));
  p.bank += (want - p.bank) * Math.min(1, dt * 10);
}

function firePlayerShots(game: Game): void {
  const p = game.player;
  const { x, y } = p;
  const top = y - 14;
  const lanes: [number, number][] = (() => {
    switch (p.spread) {
      case 0:
        return [[0, 0]];
      case 1:
        return [[-5, 0], [5, 0]];
      case 2:
        return [[0, 0], [-6, -0.14], [6, 0.14]];
      case 3:
        return [[-5, 0], [5, 0], [-8, -0.16], [8, 0.16]];
      default:
        return [[0, 0], [-6, -0.06], [6, 0.06], [-9, -0.22], [9, 0.22]];
    }
  })();
  for (const [dx, a] of lanes) firePlayer(game, x + dx, top, a, 'bolt', 1);
  if (p.echo > 0 && p.shotCount % 2 === 0) {
    firePlayer(game, x - 24, y + 4, -0.03, 'echo', 0.8);
    firePlayer(game, x + 24, y + 4, 0.03, 'echo', 0.8);
    if (p.echo > 1) {
      firePlayer(game, x - 36, y + 12, -0.09, 'echo', 0.8);
      firePlayer(game, x + 36, y + 12, 0.09, 'echo', 0.8);
    }
  }
  p.shotCount++;
  game.events.push({ type: 'shoot' });
}

function enemyFire(game: Game, e: Enemy, rng: Rng, dt: number): void {
  if (!game.player.alive || e.y < 12 || e.y > FIELD_H * 0.7 || e.x < 6 || e.x > FIELD_W - 6) return;
  const d = difficulty(game.wave);
  e.fireTimer -= dt;
  if (e.fireTimer > 0) return;
  switch (e.kind) {
    case 'mote':
      if (game.wave >= 6) fireEnemy(game, e.x, e.y, aimAt(game, e.x, e.y), 120 * d, 'orb');
      e.fireTimer = rng.range(2.8, 5.5) / d;
      break;
    case 'spindle':
      fireEnemy(game, e.x, e.y, aimAt(game, e.x, e.y), 150 * d, 'shard');
      e.fireTimer = rng.range(1.6, 2.4) / d;
      break;
    case 'splitter':
      if (game.wave >= 8) {
        const a = aimAt(game, e.x, e.y);
        fireEnemy(game, e.x, e.y, a - 0.18, 130 * d, 'orb');
        fireEnemy(game, e.x, e.y, a + 0.18, 130 * d, 'orb');
      }
      e.fireTimer = rng.range(2.4, 3.4) / d;
      break;
    case 'weaver': {
      const a = aimAt(game, e.x, e.y);
      for (const k of [-1, 0, 1]) fireEnemy(game, e.x, e.y + 6, a + k * 0.22, 145 * d, 'shard');
      e.fireTimer = rng.range(1.9, 2.5) / d;
      break;
    }
    case 'bulwark': {
      const n = 10 + Math.floor(game.wave / 5);
      const offset = rng.range(0, Math.PI);
      for (let i = 0; i < n; i++) fireEnemy(game, e.x, e.y, offset + (i / n) * Math.PI * 2, 95 * d, 'ring');
      e.fireTimer = rng.range(2.3, 2.9) / d;
      break;
    }
    case 'lancer':
      e.fireTimer = 99;
      return;
  }
  game.events.push({ type: 'enemyShot' });
}

function updateEnemy(game: Game, e: Enemy, rng: Rng, dt: number): void {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);
  const p = e.pattern;
  if (p.type === 'lance') {
    if (e.stage === 0) {
      const at = place(p, e.t);
      e.x = at.x;
      e.y = at.y;
      if (e.t >= 1.2) {
        e.stage = 1;
        e.t = 0;
        e.aimX = Math.min(FIELD_W - 16, Math.max(16, game.player.x));
      }
    } else if (e.stage === 1) {
      // Slide over to the aim line while its warning shows, then dash.
      e.x += (e.aimX - e.x) * Math.min(1, dt * 6);
      if (e.t >= p.wait) {
        e.stage = 2;
        e.t = 0;
        e.x = e.aimX;
      }
    } else {
      e.y += (380 + 160 * difficulty(game.wave)) * dt;
      if (e.y > FIELD_H + 40) e.dead = true;
    }
    return;
  }
  const at = place(p, e.t);
  e.x = at.x;
  e.y = at.y;
  if (at.gone) {
    e.dead = true;
    return;
  }
  enemyFire(game, e, rng, dt);
}

function updatePlayer(game: Game, input: Input, rng: Rng, dt: number): void {
  const p = game.player;
  if (!p.alive) {
    if (game.lives <= 0) return;
    p.respawn -= dt;
    if (p.respawn <= 0) {
      p.alive = true;
      p.x = FIELD_W / 2;
      p.y = FIELD_H - 90;
      p.invuln = RESPAWN_SAFETY;
      p.bank = 0;
    }
    return;
  }
  p.invuln = Math.max(0, p.invuln - dt);
  movePlayer(game, input, dt);
  p.fireCooldown -= dt;
  if (input.fire && p.fireCooldown <= 0) {
    firePlayerShots(game);
    p.fireCooldown = FIRE_INTERVAL[p.rapid];
  }
  if (input.nova) triggerNova(game, rng);
}

function updateWaves(game: Game, rng: Rng, dt: number): void {
  if (game.interlude > 0) {
    game.interlude -= dt;
    if (game.interlude <= 0 && isBossWave(game.wave)) game.boss = createBoss(game.wave);
    return;
  }
  game.waveTime += dt;
  while (game.nextSpawn < game.spawns.length && game.spawns[game.nextSpawn].at <= game.waveTime) {
    const s = game.spawns[game.nextSpawn++];
    spawnEnemy(game, s.kind, s.pattern);
  }
  if (waveCleared(game) && game.lives > 0) {
    // Gems still on screen fly to the Kite before the next wave.
    startWave(game, game.wave + 1, rng);
  }
}

function updateShots(game: Game, rng: Rng, dt: number): void {
  for (const s of game.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (offField(s.x, s.y)) {
      s.dead = true;
      continue;
    }
    for (const e of game.enemies) {
      if (!e.dead && near(s.x, s.y, e.x, e.y, e.r + s.r)) {
        damageEnemy(game, e, s.dmg, rng);
        s.dead = true;
        break;
      }
    }
    const boss = game.boss;
    if (!s.dead && boss && boss.phase > 0 && near(s.x, s.y, boss.x, boss.y, boss.r + s.r)) {
      damageBoss(game, s.dmg, rng);
      if (!boss.dead) game.events.push({ type: 'hit', x: s.x, y: s.y });
      s.dead = true;
    }
  }
  sweep(game.shots);

  const p = game.player;
  for (const s of game.enemyShots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (offField(s.x, s.y, 12)) s.dead = true;
    else if (p.alive && near(s.x, s.y, p.x, p.y, s.r + p.r)) {
      s.dead = true;
      hurtPlayer(game);
    }
  }
  sweep(game.enemyShots);
}

function updateCollisions(game: Game, rng: Rng): void {
  const p = game.player;
  if (!p.alive) return;
  for (const e of game.enemies) {
    if (!e.dead && near(p.x, p.y, e.x, e.y, e.r * 0.8 + p.r)) {
      if (p.invuln <= 0) damageEnemy(game, e, 4, rng);
      hurtPlayer(game);
    }
  }
  const boss = game.boss;
  if (boss && boss.phase > 0) {
    if (near(p.x, p.y, boss.x, boss.y, boss.r * 0.8 + p.r)) hurtPlayer(game);
    for (const b of boss.beams) {
      if (b.warn <= 0 && b.live > 0 && Math.abs(p.x - b.x) < b.width / 2 + p.r && p.y > boss.y) hurtPlayer(game);
    }
  }
}

function updateLoot(game: Game, dt: number): void {
  const p = game.player;
  const pullAll = game.interlude > 0 || (game.boss === null && game.enemies.length === 0);
  for (const g of game.gems) {
    g.t += dt;
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    const dist = Math.hypot(dx, dy);
    if (p.alive && (dist < 95 || (pullAll && g.t > 0.4))) {
      const pull = 560;
      g.vx = (dx / (dist || 1)) * pull;
      g.vy = (dy / (dist || 1)) * pull;
    } else {
      g.vx *= 1 - Math.min(1, dt * 2.5);
      g.vy += (45 - g.vy) * Math.min(1, dt * 2.5);
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    if (p.alive && dist < 16) {
      g.dead = true;
      game.chain++;
      game.chainTimer = CHAIN_TIME;
      game.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(game.chain / CHAIN_STEP));
      addScore(game, g.value * game.multiplier);
      game.events.push({ type: 'gem' });
    } else if (g.y > FIELD_H + 20) {
      g.dead = true;
    }
  }
  sweep(game.gems);

  for (const k of game.pickups) {
    k.t += dt;
    k.y += k.vy * dt;
    k.x += Math.sin(k.t * 2.4) * 20 * dt;
    if (p.alive && near(p.x, p.y, k.x, k.y, 22)) {
      k.dead = true;
      applyPickup(game, k.kind);
      game.events.push({ type: 'pickup', kind: k.kind, x: k.x, y: k.y });
    } else if (k.y > FIELD_H + 20) {
      k.dead = true;
    }
  }
  sweep(game.pickups);

  if (game.chainTimer > 0) {
    game.chainTimer -= dt;
    if (game.chainTimer <= 0) {
      game.chain = 0;
      game.multiplier = 1;
    }
  }
}

/**
 * Runs one fixed step (1/60 s) of the game. The events of this step are left
 * in `game.events` for sound and effects; they are cleared at the next step.
 */
export function step(game: Game, input: Input): void {
  game.events = [];
  if (game.status === 'over') return;
  const dt = STEP;
  const rng = makeRng(game.rngState);
  game.time += dt;

  updatePlayer(game, input, rng, dt);
  for (const e of game.enemies) if (!e.dead) updateEnemy(game, e, rng, dt);
  if (game.boss) updateBoss(game, game.boss, rng, dt);
  updateShots(game, rng, dt);
  updateCollisions(game, rng);
  sweep(game.enemies);
  updateLoot(game, dt);
  updateWaves(game, rng, dt);

  if (game.lives <= 0 && !game.player.alive) {
    game.overDelay -= dt;
    if (game.overDelay <= 0) {
      game.status = 'over';
      game.events.push({ type: 'gameOver' });
    }
  }
  game.rngState = rng.state();
}
