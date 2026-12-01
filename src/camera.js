import * as THREE from 'three';
import { roadPoint, roadYaw } from './road.js';
import { clampDt } from './sim.js';

/** Camera contract (unchanged framing) + moderate lateral blend + damped yaw. */
export const CAM_BACK = 9.5;
export const CAM_HEIGHT = 5.0;
export const LOOK_AHEAD = 15;
export const FOV = 64;
export const SPEED_FOV_MAX = 10;

export const CAM_OFFSET_SHARE = 0.45;
export const LOOK_OFFSET_SHARE = 0.32;
export const CAM_POS_DAMP = 6;
export const CAM_LOOK_DAMP = 6;
export const CAM_YAW_DAMP = 4;

export const LOOK_HEIGHT = 1.3;

const TAU = Math.PI * 2;

export function createCameraRig() {
  return {
    camPosition: new THREE.Vector3(),
    camLook: new THREE.Vector3(),
    camYaw: 0,
    ready: false,
  };
}

/** Shortest-path angle lerp (no whip). */
export function lerpAngle(a, b, t) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

export function wrapAngle(a) {
  let r = a % TAU;
  if (r > Math.PI) r -= TAU;
  if (r < -Math.PI) r += TAU;
  return r;
}

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();

function finiteVec(v) {
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) v.set(0, CAM_HEIGHT, 0);
}

/**
 * Update a camera rig from the **same presented pose** the car uses.
 * `pose` = { s, offset, ... } interpolated. dt is clamped. `snap` snaps once
 * (start/restart). Position, look and yaw are independently damped; no
 * overshoot; finite. Returns the rig.
 */
export function updateCameraRig(rig, pose, dt, { snap = false, road = { roadPoint, roadYaw } } = {}) {
  const s = Number.isFinite(pose.s) ? pose.s : 0;
  const offset = Number.isFinite(pose.offset) ? pose.offset : 0;
  const d = clampDt(dt);

  // Camera targets use actual presented lateral offset, moderate share.
  road.roadPoint(s - CAM_BACK, offset * CAM_OFFSET_SHARE, _pos);
  _pos.y = CAM_HEIGHT;
  road.roadPoint(s + LOOK_AHEAD, offset * LOOK_OFFSET_SHARE, _look);
  _look.y = LOOK_HEIGHT;
  finiteVec(_pos);
  finiteVec(_look);

  const targetYaw = wrapAngle(road.roadYaw(s));

  if (!rig.ready || snap) {
    rig.camPosition.copy(_pos);
    rig.camLook.copy(_look);
    rig.camYaw = targetYaw;
    rig.ready = true;
    return rig;
  }

  const posAlpha = 1 - Math.exp(-d * CAM_POS_DAMP);
  const lookAlpha = 1 - Math.exp(-d * CAM_LOOK_DAMP);
  const yawAlpha = 1 - Math.exp(-d * CAM_YAW_DAMP);

  rig.camPosition.lerp(_pos, posAlpha);
  rig.camLook.lerp(_look, lookAlpha);
  rig.camYaw = wrapAngle(lerpAngle(rig.camYaw, targetYaw, yawAlpha));

  finiteVec(rig.camPosition);
  finiteVec(rig.camLook);
  if (!Number.isFinite(rig.camYaw)) rig.camYaw = targetYaw;

  return rig;
}

export function applyCamera(camera, rig, { speed = 0, baseFov = FOV } = {}) {
  camera.position.copy(rig.camPosition);
  camera.lookAt(rig.camLook);
  const safeSpeed = Number.isFinite(speed) ? speed : 0;
  const t = Math.min(1, Math.max(0, (safeSpeed - 18) / 20));
  camera.fov = baseFov + t * SPEED_FOV_MAX;
  camera.updateProjectionMatrix();
  return camera;
}
