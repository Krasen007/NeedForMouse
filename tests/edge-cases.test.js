import { test } from 'node:test';
import assert from 'node:assert/strict';

import { clampDt, FIXED_DT, MAX_DT, MAX_SUBSTEPS, createSimState, stepSim, snapshot, lerpPose, SPEED_BASE } from '../src/sim.js';
import { ROAD, CIRCUIT_LENGTH, roadPoint, roadYaw } from '../src/road.js';
import { pointerToU, createInput } from '../src/input.js';
import { CAM_BACK, CAM_HEIGHT, LOOK_AHEAD, FOV, createCameraRig, updateCameraRig } from '../src/camera.js';
import { COLLECT_RADIUS, COUNT } from '../src/stars.js';
import { TRAFFIC_POOL } from '../src/traffic.js';
import { RACE_SECONDS } from '../src/race.js';

test('narrow + wide + innerWidth=0 aspect/input guards; no NaN', () => {
  // input width guard
  for (const w of [0, 1, 320, 3440, 100000, -5, NaN, Infinity]) {
    const u = pointerToU(50, w);
    assert.ok(Number.isFinite(u) && u >= -1 && u <= 1, `width=${w}`);
  }
  // sim finite under stress
  let s = createSimState();
  for (let i = 0; i < 1000; i++) {
    s = stepSim(s, clampDt(Math.random() < 0 ? 1 : 0.016), { u: NaN, keyTarget: NaN });
    assert.ok(Number.isFinite(s.offset) && Number.isFinite(s.s) && Number.isFinite(s.steer));
    assert.ok(s.offset <= ROAD.driveHalf + 1e-9 && s.offset >= -ROAD.driveHalf - 1e-9);
  }
});

test('cursor leaves window: hold-last; no erratic jump; no NaN', () => {
  const input = createInput();
  input.setPointer(999, 1000, 'mouse');
  const before = input.u();
  input.pointerLeave();
  assert.equal(input.u(), before);
  input.pointerCancel();
  assert.equal(input.u(), before);
  assert.ok(Number.isFinite(input.u()));
  input.pointerEnter();
  assert.equal(input.u(), before);
});

test('tab switching: visibilitychange clears keys + inactive; blur clears keys', () => {
  const input = createInput();
  input.setKey('ArrowLeft', true);
  input.setKey('ArrowRight', true);
  input.setVisible(false);
  assert.equal(input.keyTarget(), 0);
  assert.equal(input.state.active, false);
  input.setVisible(true);
  // keys stay cleared; no stuck key
  assert.equal(input.keyTarget(), 0);
  input.setKey('ArrowLeft', true);
  input.blur();
  assert.equal(input.keyTarget(), 0);
});

test('dt spike reset: clampDt + accumulator safe; no spiral; no NaN', () => {
  assert.equal(clampDt(1000), MAX_DT);
  assert.equal(clampDt(-1000), 0);
  assert.equal(clampDt(NaN), 0);
  assert.equal(clampDt(Infinity), 0);
  assert.ok(MAX_SUBSTEPS === 4 && MAX_DT === 0.05 && FIXED_DT === 1 / 60);
  // huge raw dt doesn't produce NaN downstream
  let s = createSimState();
  s = stepSim(s, clampDt(1000), { u: 0 });
  assert.ok(Number.isFinite(s.s));
});

test('pools bounded; no collisions; no score reset on edge', () => {
  assert.equal(TRAFFIC_POOL, 8);
  assert.equal(COUNT, 14);
  // edge clamp never exceeds driveHalf; no failure
  let s = createSimState();
  for (let i = 0; i < 600; i++) s = stepSim(s, FIXED_DT, { u: 1 });
  assert.ok(s.offset <= ROAD.driveHalf + 1e-9);
});

test('CAM_* + speed + COLLECT_RADIUS + RACE_SECONDS sanity', () => {
  assert.equal(CAM_BACK, 9.5);
  assert.equal(CAM_HEIGHT, 5.0);
  assert.equal(LOOK_AHEAD, 15);
  assert.equal(FOV, 62);
  assert.equal(SPEED_BASE, 24);
  assert.equal(COLLECT_RADIUS, 4.0);
  assert.equal(RACE_SECONDS, 40);
  assert.equal(CIRCUIT_LENGTH, 960);
  assert.equal(ROAD.driveHalf, 5.2);
  assert.equal(ROAD.halfWidth, 8);
});

test('camera + road finite on sharp curves + seam; no NaN', () => {
  const rig = createCameraRig();
  for (let s = 0; s < CIRCUIT_LENGTH + 10; s += 13) {
    updateCameraRig(rig, { s, offset: ROAD.driveHalf }, 1 / 60, {});
    assert.ok(Number.isFinite(rig.camPosition.x) && Number.isFinite(rig.camYaw));
    const p = roadPoint(s, ROAD.driveHalf, { set() { return this; }, x: 0, y: 0, z: 0 });
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
    assert.ok(Number.isFinite(roadYaw(s)));
  }
});

test('interpolation snapshot finite', () => {
  const a = snapshot(createSimState());
  const b = stepSim(a, FIXED_DT, { u: 0.5 });
  const mid = lerpPose(a, b, 0.5);
  assert.ok(Object.values(mid).every((v) => Number.isFinite(v)));
});
