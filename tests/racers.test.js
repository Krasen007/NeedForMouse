import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createRacers, RACER_COUNT, RACER_GRID } from '../src/racers.js';
import { CIRCUIT_LENGTH, ROAD } from '../src/road.js';

function makeRacers() {
  return createRacers(new THREE.Scene());
}

test('three racer variants on the front grid, full racer detail', () => {
  assert.equal(RACER_COUNT, 3);
  assert.deepEqual(RACER_GRID.map((s) => s.variant), ['hatch', 'muscle', 'pickup']);
  const r = makeRacers();
  assert.equal(r.poolSize, RACER_COUNT);
  assert.ok(r.slots.every((s) => s.car.detail === 'racer'));
  assert.deepEqual(r.slots.map((s) => s.car.variant), ['hatch', 'muscle', 'pickup']);
  assert.ok(r.slots.every((s) => s.s > 0 && s.s < 20));
  assert.ok(r.slots.every((s) => Math.abs(s.lane) <= ROAD.driveHalf));
  assert.ok(r.slots.every((s) => s.speed === 0));
});

test('holds on the grid at dt=0, then launches after GO', () => {
  const r = makeRacers();
  const grid = r.slots.map((s) => ({ s: s.s, lane: s.lane }));
  r.update(0, 0, 0, 0);
  assert.deepEqual(r.slots.map((s) => ({ s: s.s, lane: s.lane })), grid);
  assert.ok(r.slots.every((s) => s.speed === 0));

  r.update(0.1, 0, 0, 0.1);
  assert.ok(r.slots.every((s) => s.speed > 0));
  assert.ok(r.slots.every((s, i) => s.s > grid[i].s));
  assert.ok(r.slots.every((s) => Math.abs(s.lane) <= ROAD.driveHalf - 1 + 1e-9));
});

test('reset restores the grid and clears launch state', () => {
  const r = makeRacers();
  for (let i = 0; i < 120; i++) r.update(1 / 60, i, 0, i / 60);
  r.reset();
  assert.ok(r.slots.every((s, i) => s.s === RACER_GRID[i].s && s.lane === RACER_GRID[i].lane));
  assert.ok(r.slots.every((s) => s.speed === 0));
});

test('deterministic, bounded, no NaN, no Math.random', async () => {
  const a = makeRacers();
  const b = makeRacers();
  for (let i = 0; i < 60; i++) {
    a.update(1 / 60, i, Math.sin(i), i / 60);
    b.update(1 / 60, i, Math.sin(i), i / 60);
  }
  assert.deepEqual(a.slots.map((s) => [s.s, s.lane]), b.slots.map((s) => [s.s, s.lane]));
  assert.ok(a.slots.every((s) => Number.isFinite(s.s) && Number.isFinite(s.lane) && Number.isFinite(s.speed)));
  assert.ok(a.slots.every((s) => Math.abs(s.lane) <= ROAD.driveHalf + 1e-9));
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/racers.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.random'), 'no Math.random in racers.js');
});

test('ghost racers: player is not mutated and there are no collision outputs', () => {
  const r = makeRacers();
  const player = { s: 0, offset: 0, speed: 24, score: 3 };
  const before = { ...player };
  r.update(1 / 60, player.s, player.offset, 1);
  assert.deepEqual(player, before);
  for (const slot of r.slots) {
    assert.ok(!('collision' in slot));
    assert.ok(!('score' in slot));
  }
});

test('racers wrap distances through the circuit without NaN', () => {
  const r = makeRacers();
  r.update(1 / 60, CIRCUIT_LENGTH - 1, 0, 0.2);
  r.update(1 / 60, 0, 0, 0.3);
  assert.ok(r.slots.every((s) => Number.isFinite(s.s) && Number.isFinite(s.lane)));
});
