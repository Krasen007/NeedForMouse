import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatOrdinal,
  formatOdometer,
  speedToGearAndRpm,
  computeStandings,
  sampleTrackLoop,
} from '../src/hud.js';
import { CIRCUIT_LENGTH, setActiveMapConfig, makeMapConfig } from '../src/road.js';

test('formatOrdinal and formatOdometer handle valid and edge inputs', () => {
  assert.equal(formatOrdinal(1), '1st');
  assert.equal(formatOrdinal(2), '2nd');
  assert.equal(formatOrdinal(3), '3rd');
  assert.equal(formatOrdinal(4), '4th');
  assert.equal(formatOdometer(0), '0000.0 MI');
  assert.equal(formatOdometer(NaN), '0000.0 MI');
  assert.equal(formatOdometer(1609.344), '0001.0 MI');
});

test('speedToGearAndRpm maps 30 m/s to ~67 MPH and valid gear/rpm', () => {
  const res = speedToGearAndRpm(30);
  assert.equal(res.mph, 67);
  assert.ok(res.gear >= 1 && res.gear <= 6);
  assert.ok(res.rpm > 3 && res.rpm < 10);
  const idle = speedToGearAndRpm(0);
  assert.equal(idle.mph, 0);
  assert.equal(idle.gear, 1);
});

test('computeStandings sorts by progress and computes yard gaps', () => {
  const res = computeStandings(100, [
    { name: 'Claire', s: 120 },
    { name: 'Jack', s: 90 },
  ]);
  assert.equal(res.playerRank, 2);
  assert.equal(res.entries[0].name, 'Claire');
  assert.match(res.entries[0].gapText, /^\+ \d+ YARDS$/);
  assert.equal(res.entries[1].isPlayer, true);
  assert.equal(res.entries[1].gapText, '');
  assert.match(res.entries[2].gapText, /^- \d+ YARDS$/);
});

test('sampleTrackLoop samples real procedural circuit and branches', () => {
  setActiveMapConfig(makeMapConfig(7));
  const loop = sampleTrackLoop(64);
  assert.equal(loop.main.length, 64);
  assert.ok(loop.branches.length === 3);
  assert.equal(loop.seed, 7);
  for (const p of loop.main) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
  }
  assert.ok(CIRCUIT_LENGTH > 0);
});
