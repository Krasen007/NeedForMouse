import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  POINTER_EDGE_ZONE,
  POINTER_LOCK_GAIN,
  clampU,
  pointerToU,
  pointerLockDeltaU,
  combineU,
  createInput,
} from '../src/input.js';

test('clampU always finite in [-1,1]', () => {
  assert.equal(clampU(5), 1);
  assert.equal(clampU(-5), -1);
  assert.equal(clampU(NaN), 0);
  assert.equal(clampU(Infinity), 0);
  assert.equal(clampU(0.3), 0.3);
});

test('pointerToU clamps to [-1,1] across width', () => {
  assert.ok(Math.abs(pointerToU(0, 1000) + 1) < 0.2); // near left edge -> ~-1
  assert.ok(Math.abs(pointerToU(1000, 1000) - 1) < 1e-9);
  assert.ok(pointerToU(500, 1000) === 0 || Math.abs(pointerToU(500, 1000)) < 1e-9);
  assert.ok(pointerToU(-50, 1000) >= -1); // slipped off left -> clamped, no jump
  assert.ok(pointerToU(5000, 1000) <= 1); // slipped off right -> clamped
});

test('forgiving edge zones: full lock reachable just inside edge', () => {
  const w = 1000;
  const nearEdge = w * (1 - POINTER_EDGE_ZONE * 0.5); // inside right edge zone
  assert.ok(Math.abs(pointerToU(nearEdge, w) - 1) < 1e-9);
  assert.ok(Math.abs(pointerToU(w * POINTER_EDGE_ZONE * 0.5, w) + 1) < 1e-9);
});

test('pointer-lock relative delta guards width and gain', () => {
  assert.equal(pointerLockDeltaU(500, 1000), POINTER_LOCK_GAIN);
  assert.ok(Math.abs(pointerLockDeltaU(-250, 1000) + POINTER_LOCK_GAIN / 2) < 1e-12);
  assert.equal(pointerLockDeltaU(500, 1000, 2), 2);
  assert.equal(pointerLockDeltaU(500, 1000, 0), POINTER_LOCK_GAIN);
  assert.equal(pointerLockDeltaU(100, 0), 0);
  assert.equal(pointerLockDeltaU(NaN, 1000), 0);
  assert.equal(pointerLockDeltaU(100, NaN), 0);
});

test('pointer lock accumulates relative movement and ignores absolute pointer', () => {
  const input = createInput();
  input.setPointerLocked(true);
  assert.equal(input.state.pointerLocked, true);
  assert.equal(input.u(), 0);
  input.moveLocked(500, 1000);
  assert.equal(input.u(), 1);
  input.moveLocked(-250, 1000);
  assert.ok(Math.abs(input.u() - 0.2) < 1e-12);
  input.setPointer(0, 1000);
  assert.ok(Math.abs(input.u() - 0.2) < 1e-12);
  input.pointerLeave();
  assert.equal(input.state.active, true);
  input.setPointerLocked(false);
  assert.equal(input.state.pointerLocked, false);
  assert.equal(input.u(), 0);
});

test('narrow width + innerWidth=0 + non-finite are safe', () => {
  assert.equal(pointerToU(5, 0), 0);
  assert.equal(pointerToU(5, 1), 1); // narrow width clamps
  assert.equal(pointerToU(5, -10), 0);
  assert.equal(pointerToU(NaN, 1000), 0);
  assert.equal(pointerToU(100, NaN), 0);
  assert.equal(pointerToU(100, Infinity), 0);
  assert.equal(pointerToU(Infinity, 1000), 0);
});

test('combineU always finite [-1,1]', () => {
  assert.equal(combineU(1, 1), 1);
  assert.equal(combineU(-1, -1), -1);
  assert.equal(combineU(NaN, 0.5), 0.5);
  assert.equal(combineU(0.5, NaN), 0.5);
});

test('pointerType tracked (mouse/touch/pen)', () => {
  const input = createInput();
  input.setPointer(500, 1000, 'touch');
  assert.equal(input.state.pointerType, 'touch');
  assert.equal(input.state.touching, true);
  input.setPointer(500, 1000, 'mouse');
  assert.equal(input.state.touching, false);
  input.setPointer(500, 1000, 'pen');
  assert.equal(input.state.pointerType, 'pen');
});

test('pointerleave holds last, no snap; pointerenter restores', () => {
  const input = createInput();
  input.setPointer(900, 1000, 'mouse'); // u ~ +1
  const before = input.u();
  input.pointerLeave();
  assert.equal(input.state.active, false);
  assert.equal(input.u(), before, 'hold last on leave');
  input.pointerEnter();
  assert.equal(input.state.active, true);
  assert.equal(input.u(), before);
});

test('pointercancel holds last + inactive; no NaN', () => {
  const input = createInput();
  input.setPointer(200, 1000, 'touch');
  const before = input.u();
  input.pointerCancel();
  assert.equal(input.state.active, false);
  assert.equal(input.u(), before);
  assert.ok(Number.isFinite(input.u()));
});

test('non-finite pointer move keeps last (no erratic jump)', () => {
  const input = createInput();
  input.setPointer(800, 1000);
  const before = input.u();
  input.setPointer(NaN, 1000);
  assert.equal(input.u(), before);
  input.setPointer(800, 0); // width guard
  assert.equal(input.u(), before);
});

test('keys: left/right + clear + blur clears keys', () => {
  const input = createInput();
  input.setKey('ArrowLeft', true);
  assert.equal(input.keyTarget(), -1);
  input.setKey('ArrowRight', true);
  assert.equal(input.keyTarget(), 0);
  input.setKey('ArrowLeft', false);
  assert.equal(input.keyTarget(), 1);
  input.setKey('d', true);
  assert.equal(input.keyTarget(), 1);
  input.blur();
  assert.equal(input.keyTarget(), 0);
  assert.equal(input.state.active, false);
});

test('visibilitychange hidden clears keys + inactive; visible restores', () => {
  const input = createInput();
  input.setKey('ArrowLeft', true);
  input.setVisible(false);
  assert.equal(input.state.hidden, true);
  assert.equal(input.keyTarget(), 0);
  assert.equal(input.state.active, false);
  input.setVisible(true);
  assert.equal(input.state.hidden, false);
});

test('reset clears everything', () => {
  const input = createInput();
  input.setPointer(900, 1000, 'touch');
  input.setKey('ArrowLeft', true);
  input.reset();
  assert.equal(input.u(), 0);
  assert.equal(input.keyTarget(), 0);
  assert.equal(input.state.active, false);
});
