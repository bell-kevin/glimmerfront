import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enemyHp, KINDS, difficulty, place } from '../src/game/enemies.ts';
import { FIELD_H, FIELD_W } from '../src/game/types.ts';

test('a diving drone comes down from the top and leaves at the bottom', () => {
  const p = { type: 'dive' as const, x: 100, speed: 120, wobble: 0 };
  assert.ok(place(p, 0).y < 0);
  assert.equal(place(p, 0).x, 100);
  assert.equal(place(p, 2).gone, false);
  assert.equal(place(p, 10).gone, true);
});

test('a swoop reaches its depth halfway and leaves by the far side', () => {
  const p = { type: 'arc' as const, fromLeft: true, depth: 250, duration: 4 };
  const mid = place(p, 2);
  assert.ok(Math.abs(mid.y - 250) < 1e-9);
  assert.ok(Math.abs(mid.x - FIELD_W / 2) < 1e-9);
  assert.ok(place(p, 0).x < 0);
  const end = place(p, 4);
  assert.ok(end.x > FIELD_W);
  assert.equal(end.gone, true);
});

test('a hovering drone settles at its spot, stays, then flies off', () => {
  const p = { type: 'hover' as const, x: 180, y: 120, stay: 5, exitDown: false };
  assert.ok(place(p, 0).y < 0);
  const settled = place(p, 1.2);
  assert.ok(Math.abs(settled.x - 180) < 1e-9 && Math.abs(settled.y - 120) < 1e-9);
  assert.equal(place(p, 5).gone, false);
  assert.equal(place(p, 12).gone, true);
  const down = place({ ...p, exitDown: true }, 12);
  assert.ok(down.y > FIELD_H && down.gone);
});

test('a sweep crosses the whole field', () => {
  const p = { type: 'sweep' as const, fromLeft: false, y: 150, speed: 80, wave: 20 };
  assert.ok(place(p, 0).x > FIELD_W);
  assert.equal(place(p, 3).gone, false);
  assert.equal(place(p, 6).gone, true);
});

test('drones toughen up and shots speed up, but only so far', () => {
  assert.equal(enemyHp('mote', 1), 1);
  assert.ok(enemyHp('bulwark', 20) > KINDS.bulwark.hp);
  assert.equal(difficulty(1), 1);
  assert.ok(difficulty(10) > 1);
  assert.equal(difficulty(200), 1.8);
});
