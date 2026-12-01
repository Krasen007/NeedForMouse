/**
 * Fixed-timestep simulation core (pure, no three.js, no DOM).
 *
 * Simulation advances in fixed `FIXED_DT` slices decoupled from rendering
 * cadence; rendering interpolates between `prev` and `curr` snapshots with
 * `alpha`. Raw frame deltas are clamped to `[0, MAX_DT]` and at most
 * `MAX_SUBSTEPS` substeps run per frame to avoid spiral-of-death.
 */
import { ROAD, extraDriveHalfAt, branchInfoAt, isOnShortcut, splitIslandAt } from './road.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;
export const MAX_SUBSTEPS = 4;

/** Base cruising speed in metres/second with a visible surge. */
export const SPEED_BASE = 30;
export const SPEED_VARIATION = 2.0;

/** Soft edge cushion begins at EDGE_CUSHION_START * driveHalf; never blocks/penalizes. */
export const EDGE_CUSHION_START = 0.78;
export const EDGE_CUSHION_RATE = 6;

/** Steering damping (unchanged core feel). */
export const OFFSET_DAMP = 5.5;
export const KEYSTEER_DAMP = 7;
export const STEER_DAMP = 9;
export const STEER_MAX = 0.42;
export const LATERAL_STEER_GAIN = 0.035;

export function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return 0;
  return v < lo ? lo : v > hi ? hi : v;
}

/** Clamp a raw frame delta to [0, MAX_DT]; non-finite -> 0. */
export function clampDt(rawDt) {
  if (!Number.isFinite(rawDt)) return 0;
  return clamp(rawDt, 0, MAX_DT);
}

/** Initial simulation state. */
export function createSimState() {
  return {
    s: 0,
    offset: 0,
    steer: 0,
    keySteer: 0,
    speed: SPEED_BASE,
    time: 0,
    distance: 0,
  };
}

function finiteOr(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Advance state by one fixed step. Pure: returns a new state object.
 * `input.u` in [-1,1]; `input.keyTarget` in {-1,0,1}; optional speedOverride in m/s.
 * No failure, no score loss.
 */
export function stepSim(state, dt, input = {}) {
  const h = finiteOr(dt, FIXED_DT);
  const safeDt = h > 0 ? h : 0;

  const prevOffset = finiteOr(state.offset, 0);

  const keyTarget = clamp(finiteOr(input.keyTarget, 0), -1, 1);
  const keySteer = finiteOr(state.keySteer, 0) + (keyTarget - finiteOr(state.keySteer, 0)) * (1 - Math.exp(-safeDt * KEYSTEER_DAMP));

  const sNow = finiteOr(state.s, 0);
  const b = typeof branchInfoAt === 'function' ? branchInfoAt(sNow) : null;
  const extra = typeof extraDriveHalfAt === 'function' ? (Number(extraDriveHalfAt(sNow)) || 0) : 0;
  const driveHalf = ROAD.driveHalf + Math.max(0, extra);
  const pointerU = clamp(finiteOr(input.u, 0), -1, 1);
  const u = clamp(pointerU + keySteer, -1, 1);
  const rawTarget = u * driveHalf;
  const onBranchSide = !!(b && b.env > 0.08 && Math.sign(rawTarget) === b.side);

  let targetOffset = rawTarget;
  const edge = EDGE_CUSHION_START * driveHalf;
  const a = Math.abs(rawTarget);
  if (a > edge && !onBranchSide) {
    const t = (a - edge) / (driveHalf - edge);
    targetOffset = Math.sign(rawTarget) * (edge + (driveHalf - edge) * (1 - t));
  }

  let offset = prevOffset + (targetOffset - prevOffset) * (1 - Math.exp(-safeDt * OFFSET_DAMP));

  const oa = Math.abs(offset);
  const offsetOnBranchSide = !!(b && b.env > 0.08 && Math.sign(offset) === b.side);
  if (oa > edge && !offsetOnBranchSide) {
    const over = (oa - edge) / (driveHalf - edge);
    const restore = over * EDGE_CUSHION_RATE * safeDt;
    offset -= Math.sign(offset) * restore;
  }

  offset = clamp(offset, -driveHalf, driveHalf);

  const island = typeof splitIslandAt === 'function' ? splitIslandAt(sNow) : null;
  if (island && island.env > 0.45 && Math.abs(offset - island.center) < 0.35) {
    const side = offset >= island.center ? 1 : -1;
    const targetLane = island.center + side * 0.6;
    offset += (targetLane - offset) * (1 - Math.exp(-safeDt * 6));
  }

  const lateralVelocity = safeDt > 0 ? (offset - prevOffset) / safeDt : 0;
  const steerTarget = clamp(-lateralVelocity * LATERAL_STEER_GAIN, -STEER_MAX, STEER_MAX);
  const steer = finiteOr(state.steer, 0) + (steerTarget - finiteOr(state.steer, 0)) * (1 - Math.exp(-safeDt * STEER_DAMP));

  const time = finiteOr(state.time, 0) + safeDt;
  const shortcutBoost = typeof isOnShortcut === 'function' && isOnShortcut(finiteOr(state.s, 0), offset) ? 1.45 : 1;
  const defaultSpeed = (SPEED_BASE + Math.sin(time * 0.35) * SPEED_VARIATION) * shortcutBoost;
  const speed = Number.isFinite(input.speedOverride) && input.speedOverride >= 0
    ? input.speedOverride
    : defaultSpeed;
  const advance = speed * safeDt;

  return {
    s: finiteOr(state.s, 0) + advance,
    offset,
    steer: finiteOr(steer, 0),
    keySteer: finiteOr(keySteer, 0),
    speed,
    time,
    distance: finiteOr(state.distance, 0) + advance,
  };
}

/** Snapshot just the presented pose fields. */
export function snapshot(state) {
  return {
    s: finiteOr(state.s, 0),
    offset: finiteOr(state.offset, 0),
    steer: finiteOr(state.steer, 0),
    speed: finiteOr(state.speed, SPEED_BASE),
    time: finiteOr(state.time, 0),
    distance: finiteOr(state.distance, 0),
    keySteer: finiteOr(state.keySteer, 0),
  };
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Interpolated presented pose between two sim snapshots. */
export function lerpPose(prev, curr, alpha) {
  const t = clamp(alpha, 0, 1);
  return {
    s: lerp(prev.s, curr.s, t),
    offset: lerp(prev.offset, curr.offset, t),
    steer: lerp(prev.steer, curr.steer, t),
    speed: lerp(prev.speed, curr.speed, t),
    time: lerp(prev.time, curr.time, t),
    distance: lerp(prev.distance, curr.distance, t),
  };
}

/**
 * Fixed-step accumulator. `advance(rawDt)` clamps dt, runs up to MAX_SUBSTEPS
 * `step(FIXED_DT)` callbacks, and returns { steps, alpha, renderDt }.
 */
export function createStepper(step) {
  let accumulator = 0;

  function advance(rawDt) {
    const renderDt = clampDt(rawDt);
    accumulator += renderDt;

    let steps = 0;
    while (accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
      step(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }

    // Avoid spiral-of-death: drop backlog beyond MAX_SUBSTEPS.
    if (steps === MAX_SUBSTEPS && accumulator >= FIXED_DT) {
      accumulator %= FIXED_DT;
    }

    const alpha = accumulator / FIXED_DT;
    return { steps, alpha, renderDt, accumulator };
  }

  function reset() {
    accumulator = 0;
  }

  return {
    advance,
    reset,
    get accumulator() {
      return accumulator;
    },
  };
}

export function signedLoopDelta(a, b, L) {
  const half = L * 0.5;
  let d = (a - b + half) % L;
  if (d < 0) d += L;
  return d - half;
}

/**
 * Gentle lateral bump separation between the player and nearby cars so cars
 * physically nudge apart instead of passing through one another.
 */
export function resolveCarBump(
  playerPose,
  others = [],
  { carLength = 4.4, carWidth = 2.3, circuitLength = 960 } = {},
) {
  if (!playerPose || !Number.isFinite(playerPose.s) || !Number.isFinite(playerPose.offset)) return false;
  const minS = carLength * 0.92;
  const minLat = carWidth * 0.88;
  const driveLimit = ROAD.driveHalf - 0.3;
  let bumped = false;

  for (const other of others) {
    if (!other || !Number.isFinite(other.s) || !Number.isFinite(other.lane)) continue;
    if (Number.isFinite(other.fade) && other.fade < 0.3) continue;
    const ds = signedLoopDelta(playerPose.s, other.s, circuitLength);
    if (Math.abs(ds) >= minS) continue;

    const dLat = playerPose.offset - other.lane;
    const absLat = Math.abs(dLat);
    if (absLat >= minLat) continue;

    const pen = minLat - absLat;
    const dir = absLat > 1e-4 ? Math.sign(dLat) : (playerPose.offset >= 0 ? -1 : 1);
    playerPose.offset = clamp(playerPose.offset + dir * pen * 0.55, -ROAD.driveHalf, ROAD.driveHalf);
    other.lane = clamp(other.lane - dir * pen * 0.45, -driveLimit, driveLimit);
    bumped = true;
  }

  return bumped;
}

/**
 * Symmetric lateral bump separation between any two cars so they physically
 * nudge apart instead of passing through one another. Both cars are moved
 * equally; no score/speed effect.
 */
export function resolveCarPairBump(
  a,
  b,
  { carLength = 4.4, carWidth = 2.3, circuitLength = 960 } = {},
) {
  if (!a || !b || !Number.isFinite(a.s) || !Number.isFinite(a.lane) ||
      !Number.isFinite(b.s) || !Number.isFinite(b.lane)) return false;
  const minS = carLength * 0.92;
  const minLat = carWidth * 0.88;
  const ds = signedLoopDelta(a.s, b.s, circuitLength);
  if (Math.abs(ds) >= minS) return false;

  const dLat = a.lane - b.lane;
  const absLat = Math.abs(dLat);
  if (absLat >= minLat) return false;

  const pen = minLat - absLat;
  const dir = absLat > 1e-4 ? Math.sign(dLat) : (a.lane >= b.lane ? 1 : -1);
  const halfPen = pen * 0.5;
  const driveLimit = ROAD.driveHalf - 0.3;
  a.lane = clamp(a.lane + dir * halfPen, -driveLimit, driveLimit);
  b.lane = clamp(b.lane - dir * halfPen, -driveLimit, driveLimit);
  return true;
}
