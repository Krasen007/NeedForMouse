import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatOrdinal,
  formatOdometer,
  speedToGearAndRpm,
  computeStandings,
  sampleTrackLoop,
  computeHeatLevel,
  renderTachometer,
} from '../src/hud.js';
import { CIRCUIT_LENGTH, setActiveMapConfig, makeMapConfig } from '../src/road.js';

test('formatOrdinal and formatOdometer handle valid and edge inputs', () => {
  assert.equal(formatOrdinal(1), '1st');
  assert.equal(formatOrdinal(2), '2nd');
  assert.equal(formatOrdinal(3), '3rd');
  assert.equal(formatOrdinal(4), '4th');
  assert.equal(formatOdometer(0), '0000.0 KM');
  assert.equal(formatOdometer(NaN), '0000.0 KM');
  assert.equal(formatOdometer(1000), '0001.0 KM');
});

test('speedToGearAndRpm maps 30 m/s to 108 KM/H and valid gear/rpm', () => {
  const res = speedToGearAndRpm(30);
  assert.equal(res.kmh, 108);
  assert.ok(res.gear >= 1 && res.gear <= 6);
  assert.ok(res.rpm > 3 && res.rpm < 10);
  const idle = speedToGearAndRpm(0);
  assert.equal(idle.kmh, 0);
  assert.equal(idle.gear, 1);
});

test('computeStandings sorts by progress and computes meter gaps', () => {
  const res = computeStandings(100, [
    { name: 'Claire', s: 120 },
    { name: 'Jack', s: 90 },
  ]);
  assert.equal(res.playerRank, 2);
  assert.equal(res.entries[0].name, 'Claire');
  assert.equal(res.entries[0].gapText, '+ 20 M');
  assert.equal(res.entries[1].isPlayer, true);
  assert.equal(res.entries[1].gapText, '');
  assert.equal(res.entries[2].gapText, '- 10 M');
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

test('heat level tracks combo and turbo within five flames', () => {
  assert.equal(computeHeatLevel(0), 0);
  assert.equal(computeHeatLevel(1), 0);
  assert.equal(computeHeatLevel(2), 1);
  assert.equal(computeHeatLevel(5), 2);
  assert.equal(computeHeatLevel(10), 5);
  assert.equal(computeHeatLevel(40), 5);
  assert.equal(computeHeatLevel(3, true), 2);
  assert.equal(computeHeatLevel(0, false, true), 1);
  assert.equal(computeHeatLevel(4, true, true), 3);
  assert.equal(computeHeatLevel(NaN), 0);
  assert.equal(computeHeatLevel(-4), 0);
});

test('tachometer renders boost effects without throwing', () => {
  const writes = [];
  const ctx = new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : () => {}),
      set: (target, key, value) => {
        target[key] = value;
        writes.push([key, value]);
        return true;
      },
    },
  );
  assert.doesNotThrow(() => renderTachometer(ctx, 220, 4.5));
  assert.doesNotThrow(() =>
    renderTachometer(ctx, 220, 9.8, 1, { active: true, time: 3.2 }),
  );
  assert.ok(writes.some(([key, value]) => key === 'lineWidth' && value === 8.5));
  assert.doesNotThrow(() => renderTachometer(ctx, 0, NaN, NaN, { active: true }));
});
