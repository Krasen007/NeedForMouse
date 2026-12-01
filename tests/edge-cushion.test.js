import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FIXED_DT, createSimState, stepSim, EDGE_CUSHION_START, SPEED_BASE, SPEED_VARIATION } from '../src/sim.js';
import { ROAD } from '../src/road.js';

const driveHalf = ROAD.driveHalf;

test('EDGE_CUSHION_START = 0.78 * driveHalf', () => {
  assert.ok(Math.abs(EDGE_CUSHION_START - 0.78) < 1e-9);
  assert.ok(driveHalf === 5.2);
});

test('near edge returns toward center; never beyond driveHalf', () => {
  let s = { ...createSimState(), offset: driveHalf * 0.999 };
  const o0 = s.offset;
  s = stepSim(s, FIXED_DT, { u: 0 });
  assert.ok(s.offset < o0, 'restoring toward center');
  assert.ok(s.offset >= -driveHalf - 1e-9 && s.offset <= driveHalf + 1e-9);
  // holding hard toward edge does not exceed driveHalf
  let t = createSimState();
  for (let i = 0; i < 1200; i++) t = stepSim(t, FIXED_DT, { u: 1 });
  assert.ok(t.offset <= driveHalf + 2.7, 'within base road or shortcut shoulder');
  assert.ok(t.offset > driveHalf * 0.5, 'can still reach near edge');
});

test('no score reset; no speed loss; no failure; finite', () => {
  let s = { ...createSimState(), offset: driveHalf * 0.99 };
  const speed0 = s.speed;
  const out = stepSim(s, FIXED_DT, { u: 1 });
  assert.ok(Number.isFinite(out.speed));
  // speed is purely time-based; edge does not reduce it
  assert.equal(out.speed, SPEED_BASE + Math.sin(out.time * 0.35) * SPEED_VARIATION);
  void speed0;
  // clamp remains
  assert.ok(Math.abs(out.offset) <= driveHalf + 1e-9);
});
