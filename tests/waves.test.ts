import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS } from '../src/game/enemies.ts';
import { bossFor, createBoss } from '../src/game/boss.ts';
import { makeRng } from '../src/game/rng.ts';
import { buildWave, isBossWave } from '../src/game/waves.ts';

test('every fifth wave is a boss wave', () => {
  assert.deepEqual([1, 4, 5, 9, 10, 15, 16].map(isBossWave), [false, false, true, false, true, true, false]);
});

test('the first wave is motes only', () => {
  const spawns = buildWave(1, makeRng(1));
  assert.ok(spawns.length >= 20);
  assert.ok(spawns.every((s) => s.kind === 'mote'));
});

test('waves only bring drones that have been introduced, in time order', () => {
  for (let seed = 1; seed <= 5; seed++) {
    for (let wave = 1; wave <= 40; wave++) {
      const spawns = buildWave(wave, makeRng(seed * 100 + wave));
      if (isBossWave(wave)) {
        assert.equal(spawns.length, 0);
        continue;
      }
      assert.ok(spawns.length > 0, `wave ${wave} is empty`);
      for (let i = 1; i < spawns.length; i++) assert.ok(spawns[i].at >= spawns[i - 1].at);
      for (const s of spawns) assert.ok(KINDS[s.kind].firstWave <= wave, `${s.kind} too early in wave ${wave}`);
    }
  }
});

test('a new kind of drone leads the wave it first appears in', () => {
  for (const wave of [2, 3, 4, 6, 7]) {
    const spawns = buildWave(wave, makeRng(wave));
    const first = spawns[0].kind;
    assert.equal(KINDS[first].firstWave, wave, `wave ${wave} opens with ${first}`);
  }
});

test('later waves hold more drones', () => {
  const count = (wave: number) => buildWave(wave, makeRng(9)).length;
  assert.ok(count(14) > count(2));
});

test('the same seed builds the same wave', () => {
  assert.deepEqual(buildWave(8, makeRng(5)), buildWave(8, makeRng(5)));
});

test('the three guardians take turns, then come back tougher', () => {
  assert.deepEqual([5, 10, 15, 20].map((w) => bossFor(w).kind), ['bloom', 'tidecutter', 'twinheart', 'bloom']);
  assert.ok(createBoss(20).maxHp > createBoss(5).maxHp);
  assert.equal(createBoss(5).name, 'Hollow Bloom');
});
