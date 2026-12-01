import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  FIXED_DT,
  MAX_DT,
  MAX_SUBSTEPS,
  SPEED_BASE,
  SPEED_VARIATION,
  EDGE_CUSHION_START,
  clamp,
  clampDt,
  createSimState,
  createStepper,
  stepSim,
  lerpPose,
  snapshot,
  resolveCarBump,
} from '../src/sim.js';
import { ROAD } from '../src/road.js';

test('fixed-step constants', () => {
  assert.equal(FIXED_DT, 1 / 60);
  assert.equal(MAX_DT, 0.05);
  assert.equal(MAX_SUBSTEPS, 4);
  assert.equal(SPEED_BASE, 30);
});

test('clamp + clampDt', () => {
  assert.equal(clamp(5, -1, 1), 1);
  assert.equal(clamp(-5, -1, 1), -1);
  assert.equal(clampDt(-1), 0);
  assert.equal(clampDt(10), MAX_DT);
  assert.equal(clampDt(NaN), 0);
  assert.equal(clampDt(Infinity), 0);
  assert.equal(clampDt(0), 0);
});

test('stepSim dt=0 is a no-op for advancement', () => {
  const s = createSimState();
  const out = stepSim(s, 0, { u: 1 });
  assert.equal(out.s, s.s);
  assert.equal(out.time, s.time);
  assert.ok(Number.isFinite(out.offset));
});

test('speed override integrates 350 km/h and resumes default simulation speed cleanly', () => {
  const turboSpeed = 350 / 3.6;
  const boosted = stepSim(createSimState(), FIXED_DT, { speedOverride: turboSpeed });
  assert.equal(boosted.speed, turboSpeed);
  assert.equal(boosted.s, turboSpeed * FIXED_DT);
  assert.equal(boosted.distance, boosted.s);

  const resumed = stepSim(boosted, FIXED_DT);
  assert.ok(resumed.speed < turboSpeed);
  assert.ok(resumed.s > boosted.s);
  assert.ok(resumed.s - boosted.s < turboSpeed * FIXED_DT);
});

test('stepSim never produces NaN and clamps offset', () => {
  let s = createSimState();
  for (let i = 0; i < 600; i++) s = stepSim(s, FIXED_DT, { u: 1 });
  assert.ok(Number.isFinite(s.offset));
  assert.ok(s.offset <= ROAD.driveHalf + 1e-9);
  assert.ok(s.offset >= -ROAD.driveHalf - 1e-9);
  // hard right + cushion -> not pinned at the edge
  assert.ok(s.offset < ROAD.driveHalf);
  // no speed loss for edge
  assert.ok(s.speed >= SPEED_BASE - SPEED_VARIATION - 1e-9 && s.speed <= SPEED_BASE + SPEED_VARIATION + 1e-9);
});

test('soft edge cushion returns toward center, never penalizes', () => {
  // start near right edge, no input
  let s = { ...createSimState(), offset: ROAD.driveHalf * 0.999 };
  const first = stepSim(s, FIXED_DT, { u: 0 });
  // restoring push toward center
  assert.ok(first.offset < s.offset, `expected offset to fall, got ${first.offset} from ${s.offset}`);
  assert.ok(first.offset >= -ROAD.driveHalf - 1e-9 && first.offset <= ROAD.driveHalf + 1e-9);
  // no speed loss
  assert.equal(first.speed, SPEED_BASE + Math.sin(first.time * 0.35) * SPEED_VARIATION);
  assert.ok(Number.isFinite(first.speed));
  assert.ok(EDGE_CUSHION_START > 0 && EDGE_CUSHION_START < 1);
});

test('core steering feel preserved: clamp ±0.42, damping', () => {
  let s = createSimState();
  // slam to one side for a while
  for (let i = 0; i < 240; i++) s = stepSim(s, FIXED_DT, { u: 1 });
  assert.ok(s.steer >= -0.42 - 1e-9 && s.steer <= 0.42 + 1e-9);
});

test('same total dt -> same result across render chunking', () => {
  const total = 0.1;
  function run(chunks) {
    let state = createSimState();
    const stepper = createStepper((dt) => {
      state = stepSim(state, dt, { u: 0.4, keyTarget: 0 });
    });
    for (const c of chunks) stepper.advance(c);
    return snapshot(state);
  }

  // single total chunk == two halves only if total <= MAX_DT; use <=MAX_DT chunks
  const halves = run([total / 2, total / 2]);
  const quarters = run([total / 4, total / 4, total / 4, total / 4]);
  const tenths = run(Array(10).fill(total / 10));

  // single 0.1 chunk is clamped to MAX_DT; compare the rest
  const fine = run(Array(40).fill(0.0025)); // total 0.1, each <= MAX_DT

  for (const k of ['s', 'offset', 'steer', 'time', 'distance']) {
    assert.ok(Math.abs(halves[k] - quarters[k]) < 1e-9, `${k}: halves vs quarters`);
    assert.ok(Math.abs(halves[k] - tenths[k]) < 1e-9, `${k}: halves vs tenths`);
    assert.ok(Math.abs(halves[k] - fine[k]) < 1e-9, `${k}: halves vs fine`);
  }
});

test('MAX_SUBSTEPS prevents spiral; backlog dropped', () => {
  let state = createSimState();
  let steps = 0;
  const stepper = createStepper(() => { steps++; });
  const r = stepper.advance(100); // huge raw dt clamped to MAX_DT
  assert.ok(r.steps <= MAX_SUBSTEPS);
  assert.ok(steps <= MAX_SUBSTEPS);
  assert.ok(Number.isFinite(r.alpha));
  assert.ok(Number.isFinite(state.s));
});

test('renderDt separate from simulation; alpha in [0,1)', () => {
  const stepper = createStepper(() => {});
  const r = stepper.advance(0.001);
  assert.equal(r.renderDt, 0.001);
  assert.ok(r.alpha >= 0 && r.alpha < 1 + 1e-9);
});

test('lerpPose interpolates between snapshots', () => {
  const a = snapshot(createSimState());
  const b = { ...a, s: 10, offset: 2, steer: 0.4 };
  const mid = lerpPose(a, b, 0.5);
  assert.equal(mid.s, 5);
  assert.equal(mid.offset, 1);
  assert.ok(Math.abs(mid.steer - 0.2) < 1e-9);
  assert.equal(lerpPose(a, b, 0).s, 0);
  assert.equal(lerpPose(a, b, 1).s, 10);
});

test('resolveCarBump gently separates overlapping cars without NaN', () => {
  const player = { s: 50, offset: 0.2 };
  const other = { s: 50.5, lane: 0.0, fade: 1 };
  const bumped = resolveCarBump(player, [other]);
  assert.equal(bumped, true);
  assert.ok(player.offset > 0.2, 'player pushed right');
  assert.ok(other.lane < 0.0, 'other pushed left');
  assert.ok(Number.isFinite(player.offset) && Number.isFinite(other.lane));
});
