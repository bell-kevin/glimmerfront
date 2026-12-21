import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy, fireEnemy } from '../src/game/spawn.ts';
import { FIELD_H, FIELD_W, type Game } from '../src/game/types.ts';
import {
  applyPickup,
  CHAIN_STEP,
  createGame,
  FIRST_LIFE_AT,
  MAX_SPREAD,
  SPARE_PICKUP_POINTS,
  START_LIVES,
  step,
} from '../src/game/world.ts';
import { bot, input, run, skipInterlude } from './helpers.ts';

/** A game past the first banner with the wave's own drones cleared away. */
function quiet(seed = 1): Game {
  const g = createGame(seed);
  skipInterlude(g);
  g.spawns = [];
  g.nextSpawn = 0;
  g.enemies = [];
  g.player.invuln = 0;
  return g;
}

test('a new game starts on wave 1 with three ships and a banner', () => {
  const g = createGame(1);
  assert.equal(g.wave, 1);
  assert.equal(g.lives, START_LIVES);
  assert.equal(g.score, 0);
  assert.ok(g.interlude > 0);
  assert.ok(g.spawns.length > 0);
  assert.equal(g.status, 'playing');
});

test('drones only start arriving once the banner is gone', () => {
  const g = createGame(1);
  run(g, 1);
  assert.equal(g.enemies.length, 0);
  run(g, 2.5);
  assert.ok(g.enemies.length > 0);
});

test('the Kite moves with the keys and stays on the field', () => {
  const g = quiet();
  const x = g.player.x;
  run(g, 0.5, { moveX: 1 });
  assert.ok(g.player.x > x);
  run(g, 5, { moveX: -1, moveY: -1 });
  assert.equal(g.player.x, 14);
  assert.ok(g.player.y >= 70);
});

test('the Kite flies to a touch point', () => {
  const g = quiet();
  run(g, 0.5, { targetX: 60, targetY: 400 });
  assert.equal(g.player.x, 60);
  assert.equal(g.player.y, 400);
});

test('holding fire shoots, faster with rapid fire and wider with spread', () => {
  const g = quiet();
  run(g, 0.05, { fire: true });
  assert.equal(g.shots.length, 1);
  const shotsIn = (spread: number, rapid: number) => {
    const h = quiet();
    h.player.spread = spread;
    h.player.rapid = rapid;
    return run(h, 1, { fire: true }).filter((e) => e.type === 'shoot').length;
  };
  assert.ok(shotsIn(0, 3) > shotsIn(0, 0));
  const wide = quiet();
  wide.player.spread = MAX_SPREAD;
  run(wide, 0.02, { fire: true });
  assert.equal(wide.shots.length, 5);
});

test('a bolt destroys a mote, scores it and leaves a gem', () => {
  const g = quiet();
  spawnEnemy(g, 'mote', { type: 'drift', x: g.player.x, y: 300, vx: 0, vy: 0 });
  const events = run(g, 0.5, { fire: true });
  assert.ok(events.some((e) => e.type === 'explode' && e.kind === 'mote'));
  assert.equal(g.enemies.length, 0);
  assert.ok(g.score >= 50);
  assert.equal(g.kills, 1);
});

test('a splitter breaks into two motes', () => {
  const g = quiet();
  spawnEnemy(g, 'splitter', { type: 'drift', x: 180, y: 200, vx: 0, vy: 0 });
  g.enemies[0].hp = 1;
  g.shots.push({ x: 180, y: 210, vx: 0, vy: -10, r: 3, dmg: 1, kind: 'bolt', dead: false });
  step(g, input());
  assert.deepEqual(g.enemies.map((e) => e.kind), ['mote', 'mote']);
});

test('a hit costs a ship and a level of each power, then the Kite returns safe', () => {
  const g = quiet();
  Object.assign(g.player, { spread: 2, rapid: 1, echo: 1 });
  fireEnemy(g, g.player.x, g.player.y - 10, 0, 100, 'orb');
  const events = run(g, 0.2);
  assert.ok(events.some((e) => e.type === 'playerHit'));
  assert.equal(g.lives, START_LIVES - 1);
  assert.equal(g.player.alive, false);
  assert.deepEqual([g.player.spread, g.player.rapid, g.player.echo], [1, 0, 0]);
  run(g, 1.5);
  assert.equal(g.player.alive, true);
  assert.ok(g.player.invuln > 0);
  fireEnemy(g, g.player.x, g.player.y - 10, 0, 100, 'orb');
  run(g, 0.2);
  assert.equal(g.lives, START_LIVES - 1);
});

test('a shield takes one hit instead of a ship', () => {
  const g = quiet();
  g.player.shield = true;
  fireEnemy(g, g.player.x, g.player.y - 10, 0, 100, 'orb');
  const events = run(g, 0.2);
  assert.ok(events.some((e) => e.type === 'shieldBreak'));
  assert.equal(g.lives, START_LIVES);
  assert.equal(g.player.shield, false);
  assert.equal(g.player.alive, true);
});

test('losing the last ship ends the game', () => {
  const g = quiet();
  g.lives = 1;
  fireEnemy(g, g.player.x, g.player.y - 10, 0, 100, 'orb');
  const events = run(g, 3);
  assert.ok(events.some((e) => e.type === 'gameOver'));
  assert.equal(g.status, 'over');
  step(g, input({ fire: true }));
  assert.equal(g.shots.length, 0);
});

test('a nova turns enemy shots into gems and hurts every drone', () => {
  const g = quiet();
  for (let i = 0; i < 6; i++) fireEnemy(g, 40 + i * 40, 200, 0, 10, 'orb');
  g.wave = 12;
  spawnEnemy(g, 'bulwark', { type: 'drift', x: 180, y: 150, vx: 0, vy: 0 });
  const hp = g.enemies[0].hp;
  const novas = g.player.novas;
  step(g, input({ nova: true }));
  assert.ok(g.events.some((e) => e.type === 'nova'));
  assert.equal(g.player.novas, novas - 1);
  assert.equal(g.enemyShots.length, 0);
  assert.ok(g.gems.length >= 6);
  assert.ok(g.enemies[0].hp < hp);
});

test('no nova goes off with none left', () => {
  const g = quiet();
  g.player.novas = 0;
  const events = run(g, 0.05, { nova: true });
  assert.ok(!events.some((e) => e.type === 'nova'));
});

test('power-ups stop at their best and turn into points after that', () => {
  const g = quiet();
  for (let i = 0; i < MAX_SPREAD; i++) assert.equal(applyPickup(g, 'spread'), true);
  assert.equal(g.player.spread, MAX_SPREAD);
  assert.equal(applyPickup(g, 'spread'), false);
  assert.equal(g.score, SPARE_PICKUP_POINTS);
});

test('a power-up is collected by flying over it', () => {
  const g = quiet();
  g.pickups.push({ kind: 'echo', x: g.player.x, y: g.player.y - 4, vy: 0, t: 0, dead: false });
  const events = run(g, 0.05);
  assert.ok(events.some((e) => e.type === 'pickup' && e.kind === 'echo'));
  assert.equal(g.player.echo, 1);
});

test('collecting gems in a row raises the multiplier, and a hit resets it', () => {
  const g = quiet();
  for (let i = 0; i < CHAIN_STEP * 2; i++) {
    g.gems.push({ x: g.player.x, y: g.player.y, vx: 0, vy: 0, t: 0, value: 10, dead: false });
    step(g, input());
  }
  assert.equal(g.multiplier, 3);
  fireEnemy(g, g.player.x, g.player.y - 10, 0, 100, 'orb');
  run(g, 0.2);
  assert.equal(g.multiplier, 1);
});

test('the multiplier fades after a few quiet seconds', () => {
  const g = quiet();
  for (let i = 0; i < CHAIN_STEP; i++) {
    g.gems.push({ x: g.player.x, y: g.player.y, vx: 0, vy: 0, t: 0, value: 10, dead: false });
    step(g, input());
  }
  assert.equal(g.multiplier, 2);
  run(g, 3.5);
  assert.equal(g.multiplier, 1);
});

test('reaching the score mark gives an extra ship', () => {
  const g = quiet();
  g.score = FIRST_LIFE_AT - 10;
  g.gems.push({ x: g.player.x, y: g.player.y, vx: 0, vy: 0, t: 0, value: 20, dead: false });
  const events = run(g, 0.05);
  assert.ok(events.some((e) => e.type === 'extraLife'));
  assert.equal(g.lives, START_LIVES + 1);
});

test('clearing a wave brings on the next one', () => {
  const g = quiet();
  const events = run(g, 0.1);
  assert.ok(events.some((e) => e.type === 'waveStart' && e.wave === 2));
  assert.equal(g.wave, 2);
});

test('a guardian arrives on wave 5, and beating it moves on to wave 6', () => {
  const g = quiet();
  g.wave = 4;
  const events = run(g, 0.1);
  assert.ok(events.some((e) => e.type === 'bossWarning' && e.name === 'Hollow Bloom'));
  run(g, 2.5);
  assert.ok(g.boss);
  g.player.invuln = 999;
  // Not hurt while it is still arriving.
  g.shots.push({ x: g.boss.x, y: g.boss.y, vx: 0, vy: 0, r: 3, dmg: 50, kind: 'bolt', dead: false });
  step(g, input());
  assert.equal(g.boss!.hp, g.boss!.maxHp);
  run(g, 3);
  assert.ok(g.boss!.phase >= 1);
  g.boss!.hp = 1;
  g.shots.push({ x: g.boss!.x, y: g.boss!.y, vx: 0, vy: 0, r: 3, dmg: 5, kind: 'bolt', dead: false });
  const after = run(g, 4);
  assert.ok(after.some((e) => e.type === 'bossDown'));
  assert.ok(g.wave === 6 || after.some((e) => e.type === 'waveStart' && e.wave === 6));
  assert.ok(g.score >= 6000);
});

test("Tidecutter's beams warn before they hurt", () => {
  const g = quiet();
  g.wave = 9;
  g.player.invuln = 999;
  run(g, 0.1);
  run(g, 5.2);
  const boss = g.boss!;
  assert.equal(boss.kind, 'tidecutter');
  assert.ok(boss.phase >= 1);
  g.player.invuln = 0;
  g.enemyShots = [];
  boss.beams = [];
  boss.beams.push({ x: g.player.x, width: 30, warn: 0.5, live: 0.5 });
  boss.attack = '';
  boss.attackLeft = 0;
  boss.rest = 99;
  run(g, 0.4);
  assert.equal(g.lives, START_LIVES);
  run(g, 0.3);
  assert.equal(g.lives, START_LIVES - 1);
});

test('everything stays inside sensible bounds over a long game', () => {
  const g = createGame(2024);
  let maxShots = 0;
  run(g, 240, (game) => {
    maxShots = Math.max(maxShots, game.enemyShots.length);
    for (const e of game.enemies) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y));
      assert.ok(e.y < FIELD_H + 100 && e.x > -200 && e.x < FIELD_W + 200);
    }
    return bot(game);
  });
  assert.ok(g.wave >= 4, `only reached wave ${g.wave}`);
  assert.ok(g.score > 0);
  assert.ok(maxShots < 400);
});

test('the same seed and controls play out exactly the same', () => {
  const play = () => {
    const g = createGame(77);
    run(g, 60, bot);
    return [g.score, g.wave, g.lives, g.kills, g.time];
  };
  assert.deepEqual(play(), play());
});

test('different seeds give different games', () => {
  const a = createGame(1);
  const b = createGame(2);
  assert.notDeepEqual(
    a.spawns.map((s) => s.pattern),
    b.spawns.map((s) => s.pattern),
  );
});
