import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addScore, cleanName, parseScores, qualifies, TABLE_SIZE, type ScoreEntry } from '../src/game/scores.ts';

const row = (score: number, i = 0): ScoreEntry => ({ name: `P${i}`, score, wave: 1, date: `2026-12-21T00:00:${String(i).padStart(2, '0')}Z` });

test('the table keeps the ten best, highest first', () => {
  let table: ScoreEntry[] = [];
  for (let i = 0; i < 15; i++) table = addScore(table, row((i * 7919) % 1000 + 1, i)).table;
  assert.equal(table.length, TABLE_SIZE);
  for (let i = 1; i < table.length; i++) assert.ok(table[i - 1].score >= table[i].score);
});

test('addScore says where the new run landed', () => {
  const table = [row(500, 1), row(300, 2)];
  assert.equal(addScore(table, row(400, 3)).rank, 1);
  assert.equal(addScore(table, row(900, 4)).rank, 0);
});

test('a run that does not make a full table is left out', () => {
  const full = Array.from({ length: TABLE_SIZE }, (_, i) => row(1000 + i, i));
  assert.equal(qualifies(full, 999), false);
  assert.equal(qualifies(full, 1001), true);
  assert.equal(addScore(full, row(5, 30)).rank, -1);
  assert.equal(qualifies([], 0), false);
  assert.equal(qualifies([], 10), true);
});

test('on a tie, the earlier run stays above', () => {
  const { table, rank } = addScore([row(500, 1)], row(500, 9));
  assert.equal(rank, 1);
  assert.equal(table[0].name, 'P1');
});

test('names are tidied and kept short', () => {
  assert.equal(cleanName('   '), 'Pilot');
  assert.equal(cleanName('  Ada   Lovelace  '), 'Ada Lovelace');
  assert.equal(cleanName('A very long name indeed'), 'A very long');
  assert.equal(cleanName('Kev\u0007in'), 'Kevin');
});

test('a stored table that is broken or tampered with is cleaned up', () => {
  assert.deepEqual(parseScores(null), []);
  assert.deepEqual(parseScores('not json'), []);
  assert.deepEqual(parseScores('{"a":1}'), []);
  const parsed = parseScores(JSON.stringify([row(100, 1), { name: 'x', score: 'lots' }, { ...row(-5, 2) }, row(300, 3)]));
  assert.deepEqual(parsed.map((r) => r.score), [300, 100]);
});
