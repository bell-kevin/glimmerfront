import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPad, type PadLike } from '../src/ui/gamepad.ts';

const pad = (axes: number[], pressed: number[] = []): PadLike => ({
  connected: true,
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
});

test('the left stick steers, with a small dead zone', () => {
  assert.deepEqual([readPad(pad([0.1, -0.15]), []).x, readPad(pad([0.1, -0.15]), []).y], [0, 0]);
  const s = readPad(pad([0.7, -0.5]), []);
  assert.equal(s.x, 0.7);
  assert.equal(s.y, -0.5);
});

test('the d-pad steers at full speed', () => {
  const s = readPad(pad([0, 0], [14, 13]), []);
  assert.equal(s.x, -1);
  assert.equal(s.y, 1);
});

test('A or the right trigger fires while held', () => {
  assert.equal(readPad(pad([0, 0], [0]), [true]).fire, true);
  assert.equal(readPad(pad([0, 0], [7]), []).fire, true);
  assert.equal(readPad(pad([0, 0]), []).fire, false);
});

test('nova and Start count once per press, not while held', () => {
  const before: boolean[] = [];
  assert.equal(readPad(pad([0, 0], [1]), before).nova, true);
  const held = Array.from({ length: 17 }, (_, i) => i === 1 || i === 9);
  assert.equal(readPad(pad([0, 0], [1]), held).nova, false);
  assert.equal(readPad(pad([0, 0], [2]), before).nova, true);
  assert.equal(readPad(pad([0, 0], [9]), before).start, true);
  assert.equal(readPad(pad([0, 0], [9]), held).start, false);
});
