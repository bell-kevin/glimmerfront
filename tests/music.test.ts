import { test } from 'node:test';
import assert from 'node:assert/strict';
import { midiHz, notesAt, SONGS } from '../src/ui/music.ts';

test('every tune has eight steps in each bar of its lead line', () => {
  for (const [name, def] of Object.entries(SONGS)) {
    assert.ok(def.bpm >= 60 && def.bpm <= 180, name);
    assert.ok(def.chords.length > 0, name);
    for (const bar of def.lead) assert.equal(bar.length, 8, name);
  }
});

test('notes stay in a pleasant range and loop cleanly', () => {
  for (const def of Object.values(SONGS)) {
    const loop = def.chords.length * 8 * def.lead.length;
    for (let i = 0; i < loop; i++) {
      const n = notesAt(def, i);
      assert.ok(n.bass >= 28 && n.bass <= 60);
      assert.ok(n.arp >= 50 && n.arp <= 84);
      if (n.lead !== null) assert.ok(n.lead >= 55 && n.lead <= 90);
      assert.deepEqual(notesAt(def, i + loop), n);
    }
  }
});

test('only the wave and guardian tunes have drums', () => {
  assert.equal(notesAt(SONGS.title, 0).kick, false);
  assert.equal(notesAt(SONGS.field, 0).kick, true);
  assert.equal(notesAt(SONGS.guardian, 2).snare, true);
});

test('A above middle C is 440 Hz', () => {
  assert.equal(midiHz(69), 440);
  assert.ok(Math.abs(midiHz(81) - 880) < 1e-9);
});
