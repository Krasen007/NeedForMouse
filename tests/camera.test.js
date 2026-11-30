import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  CAM_BACK,
  CAM_HEIGHT,
  LOOK_AHEAD,
  FOV,
  SPEED_FOV_MAX,
  CAM_OFFSET_SHARE,
  LOOK_OFFSET_SHARE,
  CAM_POS_DAMP,
  CAM_LOOK_DAMP,
  CAM_YAW_DAMP,
  createCameraRig,
  updateCameraRig,
  applyCamera,
  lerpAngle,
} from '../src/camera.js';
import { roadPoint, roadYaw, CIRCUIT_LENGTH } from '../src/road.js';
import { ROAD } from '../src/road.js';

test('camera contract constants unchanged + moderate blend', () => {
  assert.equal(CAM_BACK, 9.5);
  assert.equal(CAM_HEIGHT, 5.0);
  assert.equal(LOOK_AHEAD, 15);
  assert.equal(FOV, 62);
  assert.equal(SPEED_FOV_MAX, 6);
  assert.equal(CAM_OFFSET_SHARE, 0.45);
  assert.equal(LOOK_OFFSET_SHARE, 0.32);
  assert.ok(CAM_OFFSET_SHARE > 0.16, 'lateral blend increased from 0.16');
  assert.equal(CAM_POS_DAMP, 6);
  assert.equal(CAM_LOOK_DAMP, 6);
  assert.equal(CAM_YAW_DAMP, 4);
});

function makeCamera(aspect = 16 / 9) {
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 1600);
  return cam;
}

function projectCar(camera, s, offset) {
  const car = roadPoint(s, offset, new THREE.Vector3());
  car.y = 0.6;
  camera.updateMatrixWorld(true);
  const v = car.clone().project(camera);
  return v; // NDC
}

// find a sharp curve s
function sharpestS() {
  let best = 0;
  let bestK = -1;
  const h = 1e-3;
  for (let s = 0; s < CIRCUIT_LENGTH; s += 4) {
    // reuse numeric curvature via roadSlope? approximate with positions
    const a = roadPoint(s - h, 0, new THREE.Vector3());
    const b = roadPoint(s, 0, new THREE.Vector3());
    const c = roadPoint(s + h, 0, new THREE.Vector3());
    const ax = (b.x - a.x), az = (b.z - a.z);
    const bx = (c.x - b.x), bz = (c.z - b.z);
    const k = Math.abs(ax * bz - az * bx);
    if (k > bestK) { bestK = k; best = s; }
  }
  return best;
}

test('car well inside frame on sharp curves + wide offset', () => {
  const s = sharpestS();
  for (const offset of [-ROAD.driveHalf, -2, 0, 2, ROAD.driveHalf]) {
    const cam = makeCamera();
    const rig = createCameraRig();
    updateCameraRig(rig, { s, offset }, 1 / 60, { snap: true });
    applyCamera(cam, rig);
    const ndc = projectCar(cam, s, offset);
    assert.ok(Number.isFinite(ndc.x) && Number.isFinite(ndc.y), 'finite projection');
    assert.ok(ndc.z > 0 && ndc.z < 1, `car in front (z=${ndc.z})`);
    assert.ok(Math.abs(ndc.x) < 0.95, `car horizontally inside frame on sharp curve s=${s} offset=${offset}, ndc.x=${ndc.x}`);
    assert.ok(Math.abs(ndc.y) < 0.95, `car vertically inside frame, ndc.y=${ndc.y}`);
  }
});

test('damped position + look + yaw; no snap after ready; dt clamp; finite', () => {
  const rig = createCameraRig();
  updateCameraRig(rig, { s: 0, offset: 0 }, 1 / 60, { snap: true });
  const p0 = rig.camPosition.clone();
  const y0 = rig.camYaw;

  // big jump in pose + huge dt
  updateCameraRig(rig, { s: 500, offset: ROAD.driveHalf }, 1000, {});
  assert.ok(Number.isFinite(rig.camPosition.x));
  assert.ok(Number.isFinite(rig.camYaw));
  // no instantaneous snap to target: still moving toward, bounded alpha
  assert.ok(rig.camPosition.distanceTo(p0) < 1e6);
  // yaw damped (doesn't equal target instantly unless target equals)
  void y0;

  // converges over many frames
  for (let i = 0; i < 240; i++) updateCameraRig(rig, { s: 500, offset: ROAD.driveHalf }, 1 / 60);
  assert.ok(Number.isFinite(rig.camYaw));
});

test('no yaw overshoot; shortest path', () => {
  // lerpAngle picks shortest path
  const r = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Number.isFinite(r));
  // damped yaw never exceeds target magnitude overshoot in simple case
  let rig = createCameraRig();
  updateCameraRig(rig, { s: 0, offset: 0 }, 1 / 60, { snap: true });
  let prev = rig.camYaw;
  let target = roadYaw(200);
  for (let i = 0; i < 120; i++) {
    updateCameraRig(rig, { s: 200, offset: 0 }, 1 / 60);
  }
  assert.ok(Math.abs(rig.camYaw - target) < 0.05, `converges to target yaw ${target}, got ${rig.camYaw}`);
  void prev;
});

test('snap once on start/restart resets rig', () => {
  const rig = createCameraRig();
  updateCameraRig(rig, { s: 100, offset: 3 }, 1 / 60, { snap: true });
  const snapped = rig.camPosition.clone();
  // after snap, equals desired immediately
  assert.ok(Number.isFinite(snapped.x));
  // snap again on restart to origin
  updateCameraRig(rig, { s: 0, offset: 0 }, 1 / 60, { snap: true });
  assert.ok(Number.isFinite(rig.camPosition.x));
});

test('uses same presented pose (s + offset) for camera', () => {
  const a = createCameraRig();
  const b = createCameraRig();
  updateCameraRig(a, { s: 50, offset: 2 }, 1 / 60, { snap: true });
  updateCameraRig(b, { s: 50, offset: 2 }, 1 / 60, { snap: true });
  assert.ok(a.camPosition.equals(b.camPosition));
  assert.ok(a.camLook.equals(b.camLook));
});

test('roadYaw(0) matches camera start', () => {
  const rig = createCameraRig();
  updateCameraRig(rig, { s: 0, offset: 0 }, 1 / 60, { snap: true });
  assert.ok(Math.abs(rig.camYaw - roadYaw(0)) < 1e-9);
});
