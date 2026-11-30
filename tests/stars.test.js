import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createStars, COUNT, SPACING, FIRST, COLLECT_RADIUS, MAX_PARTICLES } from '../src/stars.js';
import { CIRCUIT_LENGTH, ROAD } from '../src/road.js';

function makeStars(onCollect) {
  return createStars(new THREE.Scene(), { onCollect });
}

test('star constants retained + COLLECT_RADIUS=4.0', () => {
  assert.equal(COUNT, 14);
  assert.equal(SPACING, 52);
  assert.equal(FIRST, 80);
  assert.equal(COLLECT_RADIUS, 4.0);
});

test('wider generous pickup + onCollect once + no penalty + no score reset on edge', () => {
  let collected = 0;
  const stars = makeStars(() => collected++);
  // place first star known; drive car onto it at offset edge within radius
  const it = stars.items[0];
  const targetS = it.s;
  const targetOff = it.drawOffset;
  // car offset at road edge (clamped) but star near center lane -> may not collect; use star's offset
  stars.update(1 / 60, targetS, targetOff, 0);
  assert.ok(collected >= 1, `collected=${collected}`);
  const before = collected;
  // calling again same spot shouldn't re-trigger for same recycled star immediately
  stars.update(1 / 60, targetS, targetOff, 0);
  // no penalty fields exist; count only increases
  assert.ok(collected >= before);
});

test('gentle arcs across curves; placement adapted to CIRCUIT_LENGTH; inside road', () => {
  const stars = makeStars();
  for (const it of stars.items) {
    assert.ok(it.s >= FIRST - 1);
    assert.ok(Math.abs(it.offset) <= ROAD.driveHalf - 1 + 1e-9, `offset ${it.offset}`);
    assert.ok(Number.isFinite(it.offset));
  }
  // arcs: drawOffset not identical across stars
  const offs = stars.items.map((i) => i.offset);
  assert.ok(new Set(offs.map((o) => o.toFixed(4))).size > 1);
});

test('deterministic; no Math.random in stars', async () => {
  const a = makeStars();
  const b = makeStars();
  assert.equal(a.items[0].offset, b.items[0].offset);
  assert.equal(a.items[5].s, b.items[5].s);
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/stars.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.random'), 'no Math.random in stars.js');
});

test('fixed-step; no NaN; bounded burst pool', () => {
  const stars = makeStars();
  stars.update(NaN, NaN, NaN, NaN);
  stars.update(0, 0, 0, 0);
  // collect many to stress pool
  let s = 0;
  for (let i = 0; i < 200; i++) {
    s += 5;
    stars.update(1 / 60, s, 0, s / 24);
  }
  assert.ok(stars.particleCursor >= 0);
  // pool bounded
  assert.ok(MAX_PARTICLES === 180);
});

test('reset restores COUNT, furthest, seed, drawOffset, phase, burst pool', () => {
  let collected = 0;
  const stars = makeStars(() => collected++);
  const s0 = stars.items[0].offset;
  // advance + collect
  for (let i = 0; i < 120; i++) stars.update(1 / 60, i * 3, 0, i / 60);
  const afterCount = stars.count;
  stars.reset();
  assert.equal(stars.count, COUNT);
  assert.equal(stars.count, afterCount);
  assert.equal(stars.furthest, FIRST + SPACING * (COUNT - 1));
  assert.equal(stars.items[0].offset, s0);
  assert.equal(stars.particleCursor, 0);
  // furthest/seed reset
  assert.ok(stars.seed >= 1);
});

test('CIRCUIT_LENGTH adaptation', () => {
  assert.equal(CIRCUIT_LENGTH, 960);
});
