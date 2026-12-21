import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/game/rng.ts';

test('the same seed gives the same numbers', () => {
  const a = makeRng(42);
  const b = makeRng(42);
  for (let i = 0; i < 50; i++) assert.equal(a.next(), b.next());
});

test('carrying the state on continues the same sequence', () => {
  const a = makeRng(7);
  a.next();
  a.next();
  const b = makeRng(a.state());
  assert.equal(a.next(), b.next());
});

test('numbers stay in range', () => {
  const r = makeRng(3);
  for (let i = 0; i < 1000; i++) {
    const n = r.next();
    assert.ok(n >= 0 && n < 1);
    const k = r.int(6);
    assert.ok(Number.isInteger(k) && k >= 0 && k < 6);
    const x = r.range(-2, 5);
    assert.ok(x >= -2 && x < 5);
  }
});
