/**
 * Robust input (pure, no DOM). Pointer events with smooth clamping and
 * forgiving edge zones; no erratic jumps when a hand slips off an edge;
 * pointerleave/pointercancel hold-last; pointerenter restores; blur and
 * visibilitychange clear keys + mark inactive; width guard; no NaN.
 */
import { clamp } from './sim.js';

/** Outer band (fraction of width) that counts as forgiving full-lock edge. */
export const POINTER_EDGE_ZONE = 0.08;
export const POINTER_LOCK_GAIN = 1.6;

export const KEY_LEFT = ['ArrowLeft', 'a', 'A'];
export const KEY_RIGHT = ['ArrowRight', 'd', 'D'];

export function clampU(u) {
  if (!Number.isFinite(u)) return 0;
  return clamp(u, -1, 1);
}

/**
 * Map clientX to steering u in [-1,1]. Width guard: non-finite width or
 * width<=0 -> 0; non-finite clientX -> 0. `edgeZone` (0..0.49) makes outer
 * band forgiving: full lock is reachable slightly before the physical edge,
 * and clamping prevents jumps when a hand slips off.
 */
export function pointerToU(clientX, width, edgeZone = POINTER_EDGE_ZONE) {
  if (!Number.isFinite(clientX)) return 0;
  if (!Number.isFinite(width) || width <= 0) return 0;
  const raw = (clientX / width) * 2 - 1; // [-1,1] across width
  const z = clamp(edgeZone, 0, 0.49);
  const scaled = raw / (1 - z); // reach ±1 inside the edge zone, then clamp
  return clampU(scaled);
}

export function pointerLockDeltaU(dx, width, gain = POINTER_LOCK_GAIN) {
  if (!Number.isFinite(dx) || !Number.isFinite(width) || width <= 0) return 0;
  const g = Number.isFinite(gain) && gain > 0 ? gain : POINTER_LOCK_GAIN;
  return (dx / (width * 0.5)) * g;
}

/** Combine pointer + keyboard into u in [-1,1]; always finite. */
export function combineU(pointerU, keySteer) {
  return clampU((Number.isFinite(pointerU) ? pointerU : 0) + (Number.isFinite(keySteer) ? keySteer : 0));
}

export function createInput() {
  const state = {
    pointerU: 0,
    lastPointerU: 0,
    active: false,
    pointerType: 'mouse',
    touching: false,
    keys: { left: false, right: false },
    keySteer: 0,
    hidden: false,
    hasPointer: false,
    pointerLocked: false,
  };

  function setPointer(clientX, width, pointerType = 'mouse') {
    if (state.pointerLocked) return state.pointerU;
    const u = pointerToU(clientX, width);
    // Non-finite clientX/width -> keep last (no erratic jump).
    if (Number.isFinite(clientX) && Number.isFinite(width) && width > 0) {
      state.pointerU = u;
      state.lastPointerU = u;
      state.active = true;
    }
    if (typeof pointerType === 'string') {
      state.pointerType = pointerType;
      state.touching = pointerType === 'touch';
    }
    state.hasPointer = true;
    return state.pointerU;
  }

  function setPointerLocked(locked) {
    state.pointerLocked = locked === true;
    state.pointerU = 0;
    state.lastPointerU = 0;
    state.pointerType = 'mouse';
    state.touching = false;
    state.hasPointer = state.pointerLocked;
    state.active = state.pointerLocked;
    return state.pointerLocked;
  }

  function moveLocked(dx, width) {
    if (!state.pointerLocked) return state.pointerU;
    if (!Number.isFinite(dx) || !Number.isFinite(width) || width <= 0) return state.pointerU;
    const next = clampU(state.pointerU + pointerLockDeltaU(dx, width));
    state.pointerU = next;
    state.lastPointerU = next;
    state.active = true;
    state.hasPointer = true;
    return next;
  }

  /** pointerleave / pointercancel: hold last value, mark inactive; no snap. */
  function pointerLeave() {
    if (state.pointerLocked) return state.pointerU;
    state.active = false;
    state.touching = false;
    // hold last pointerU (no snap to center or edge)
    return state.pointerU;
  }

  function pointerCancel() {
    if (state.pointerLocked) return state.pointerU;
    state.active = false;
    state.touching = false;
    return state.pointerU;
  }

  /** pointerenter / pointerdown restore active. */
  function pointerEnter() {
    state.active = true;
    return state.pointerU;
  }

  function setKey(code, down) {
    if (KEY_LEFT.includes(code)) state.keys.left = down;
    if (KEY_RIGHT.includes(code)) state.keys.right = down;
    return state.keys;
  }

  function clearKeys() {
    state.keys.left = false;
    state.keys.right = false;
    state.keySteer = 0;
  }

  /** window blur: clear keys + mark inactive. */
  function blur() {
    clearKeys();
    state.active = false;
    state.touching = false;
    state.pointerLocked = false;
  }

  /** visibilitychange; when hidden, clear keys + inactive. Returns hidden. */
  function setVisible(visible) {
    state.hidden = !visible;
    if (!visible) {
      clearKeys();
      state.active = false;
      state.touching = false;
      state.pointerLocked = false;
    }
    return state.hidden;
  }

  function keyTarget() {
    return (state.keys.right ? 1 : 0) - (state.keys.left ? 1 : 0);
  }

  /** current u in [-1,1]; always finite. */
  function u() {
    return combineU(state.pointerU, 0); // keySteer applied in sim
  }

  function reset() {
    state.pointerU = 0;
    state.lastPointerU = 0;
    state.active = false;
    state.pointerType = 'mouse';
    state.touching = false;
    state.hasPointer = false;
    state.pointerLocked = false;
    clearKeys();
    state.hidden = false;
  }

  return {
    state,
    setPointer,
    setPointerLocked,
    moveLocked,
    pointerLeave,
    pointerCancel,
    pointerEnter,
    setKey,
    clearKeys,
    blur,
    setVisible,
    keyTarget,
    u,
    reset,
  };
}
