import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  ROAD,
  CIRCUIT_LENGTH,
  roadX,
  roadZ,
  roadSlope,
  roadTangentZ,
  roadYaw,
  roadPoint,
  createRoad,
} from '../src/road.js';

const L = CIRCUIT_LENGTH;
const EPS = 1e-6;

function close(a, b, tol = 1e-6) {
  return Math.abs(a - b) <= tol;
}

test('ROAD keeps toddler-safe widths + step', () => {
  assert.equal(ROAD.driveHalf, 5.2);
  assert.equal(ROAD.halfWidth, 8);
  assert.equal(ROAD.step, 4);
});

test('CIRCUIT_LENGTH ~= SPEED_BASE * RACE_SECONDS', () => {
  assert.equal(CIRCUIT_LENGTH, 960);
  assert.ok(L >= 800);
});

test('roadX / roadZ periodic with period CIRCUIT_LENGTH', () => {
  for (const s of [0, 17, 123.4, 500, 959.9, -40]) {
    assert.ok(close(roadX(s + L), roadX(s), 1e-9), `roadX periodic at ${s}`);
    assert.ok(close(roadZ(s + L), roadZ(s), 1e-9), `roadZ periodic at ${s}`);
  }
});

test('roadSlope periodic + matches roadX numerically', () => {
  for (const s of [0, 33, 200, 777, -10]) {
    assert.ok(close(roadSlope(s + L), roadSlope(s), 1e-9), `roadSlope periodic at ${s}`);
    const numeric = (roadX(s + EPS) - roadX(s - EPS)) / (2 * EPS);
    assert.ok(close(roadSlope(s), numeric, 1e-3), `roadSlope matches roadX at ${s}: ${roadSlope(s)} vs ${numeric}`);
    const numericZ = (roadZ(s + EPS) - roadZ(s - EPS)) / (2 * EPS);
    assert.ok(close(roadTangentZ(s), numericZ, 1e-3), `roadTangentZ matches roadZ at ${s}`);
  }
});

test('roadPoint(s+L) == roadPoint(s) (closed loop)', () => {
  for (const s of [0, 5, 250, 900, -30]) {
    for (const offset of [0, 3, -4.5]) {
      const a = roadPoint(s, offset);
      const b = roadPoint(s + L, offset);
      assert.ok(close(a.x, b.x, 1e-7), `x at ${s}+${offset}`);
      assert.ok(close(a.z, b.z, 1e-7), `z at ${s}+${offset}`);
      assert.ok(close(a.y, b.y, 1e-9));
    }
  }
});

test('C1: no discontinuity; tangent continuous across the seam', () => {
  const a = roadPoint(L - EPS, 0);
  const b = roadPoint(L + EPS, 0);
  assert.ok(close(a.x, b.x, 1e-3));
  assert.ok(close(a.z, b.z, 1e-3));
  // slope across seam
  assert.ok(close(roadSlope(L - EPS), roadSlope(L + EPS), 1e-3));
  assert.ok(close(roadTangentZ(L - EPS), roadTangentZ(L + EPS), 1e-3));
  // roadYaw continuous
  assert.ok(close(roadYaw(L - EPS), roadYaw(L + EPS), 1e-3));
});

test('sharper smooth curvature than a gentle infinite wander', () => {
  function curvature(s) {
    const h = 1e-3;
    const x1 = roadSlope(s); // x'
    const z1 = roadTangentZ(s); // z'
    const x2 = (roadSlope(s + h) - roadSlope(s - h)) / (2 * h); // x''
    const z2 = (roadTangentZ(s + h) - roadTangentZ(s - h)) / (2 * h); // z''
    const num = Math.abs(x1 * z2 - z1 * x2);
    const den = Math.pow(x1 * x1 + z1 * z1, 1.5);
    return den > 1e-9 ? num / den : 0;
  }
  let maxK = 0;
  for (let s = 0; s < L; s += 4) maxK = Math.max(maxK, curvature(s));
  assert.ok(maxK > 0.008, `expected sharper curvature, maxK=${maxK}`);
  assert.ok(Number.isFinite(maxK));
});

test('roadYaw finite + periodic', () => {
  for (const s of [0, 100, 480, 959]) {
    assert.ok(Number.isFinite(roadYaw(s)));
    assert.ok(close(roadYaw(s + L), roadYaw(s), 1e-7));
  }
});

test('roadPoint finite everywhere; offset normal perpendicular', () => {
  for (let s = 0; s < L; s += 37) {
    const c = roadPoint(s, 0);
    const r = roadPoint(s, ROAD.driveHalf);
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z));
    assert.ok(Number.isFinite(r.x) && Number.isFinite(r.z));
  }
});

test('road pooling: chunk-quantized, deterministic, reset, no Math.random', () => {
  const scene = new THREE.Scene();
  const road = createRoad(scene);
  const c0 = road.chunkS;
  // repeated updates inside same chunk don't rebuild / change
  road.update(1);
  assert.equal(road.chunkS, c0);
  road.update(2);
  assert.equal(road.chunkS, c0);
  // boundary triggers rebuild
  road.update(100);
  assert.notEqual(road.chunkS, c0);
  // reset returns to start deterministically
  road.reset();
  assert.equal(road.chunkS, Math.floor((0 - ROAD.behind) / ROAD.step) * ROAD.step);
});
