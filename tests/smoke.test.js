import { test } from 'node:test';
import assert from 'node:assert/strict';

import { roadPoint, ROAD } from '../src/road.js';
import { hash } from '../src/rand.js';
import { CAR } from '../src/car.js';

test('roadPoint(0) is finite and on the road', () => {
  const p = roadPoint(0, 0);
  assert.ok(Number.isFinite(p.x));
  assert.ok(Number.isFinite(p.z));
  assert.equal(p.y, 0);
});

test('hash is deterministic 0..1', () => {
  const a = hash(12.3);
  const b = hash(12.3);
  assert.equal(a, b);
  assert.ok(a >= 0 && a < 1);
});

test('CAR hard points are measured and shared', () => {
  assert.equal(CAR.length, 4.4);
  assert.equal(CAR.width, 2.3);
  assert.equal(CAR.wheelbase, 2.62);
  assert.equal(CAR.track, 1.96);
  assert.equal(CAR.tireRadius, 0.5);
});

test('ROAD keeps toddler-safe widths', () => {
  assert.equal(ROAD.driveHalf, 5.2);
  assert.equal(ROAD.halfWidth, 8);
});
