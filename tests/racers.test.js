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

test('deterministic, bounded, and finite', () => {
  const a = makeRacers();
  const b = makeRacers();
  for (let i = 0; i < 60; i++) {
    a.update(1 / 60, i, Math.sin(i), i / 60);
    b.update(1 / 60, i, Math.sin(i), i / 60);
  }
  assert.deepEqual(a.slots.map((s) => [s.s, s.lane]), b.slots.map((s) => [s.s, s.lane]));
  assert.ok(a.slots.every((s) => Number.isFinite(s.s) && Number.isFinite(s.lane) && Number.isFinite(s.speed)));
  assert.ok(a.slots.every((s) => Math.abs(s.lane) <= ROAD.driveHalf + 1e-9));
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

test('nameplates carry live ranks that follow distance and reset', () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = {
    createElement() {
      let context;
      const canvas = {
        width: 0,
        height: 0,
        getContext() {
          context ??= new Proxy(
            {
              clearRect() { this.lastText = null; },
              fillText(text) { this.lastText = text; },
              createLinearGradient() { return { addColorStop() {} }; },
            },
            {
              get: (target, key) => (key in target ? target[key] : () => {}),
              set: (target, key, value) => {
                target[key] = value;
                return true;
              },
            },
          );
          return context;
        },
      };
      return canvas;
    },
  };
  let r;
  try {
    r = makeRacers();
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  }
  assert.equal(r.nameplateRanks.length, RACER_COUNT);
  assert.deepEqual([...r.nameplateRanks].sort((a, b) => a - b), [1, 2, 2]);
  assert.equal(r.nameplateCount, RACER_COUNT);
  assert.ok(r.slots.every((s) => s.plate !== null));

  r.slots[0].distance = 300;
  r.slots[1].distance = 100;
  r.slots[2].distance = 200;
  r.update(0, 0, 0, 0, 0);
  assert.deepEqual(r.slots.map((slot) => slot.rank), [1, 3, 2]);
  assert.deepEqual(r.slots.map((slot) => slot.plate.ctx.lastText), [
    '1st Claire',
    '3rd Jack',
    '2nd Daryl',
  ]);

  r.update(0, 150, 0, 0.1, 150);
  assert.ok(r.slots[1].rank >= 2);
  r.reset();
  assert.deepEqual([...r.nameplateRanks].sort((a, b) => a - b), [1, 2, 2]);
  assert.ok(r.slots.every((s) => s.rank >= 1 && s.rank <= RACER_COUNT + 1));
});
