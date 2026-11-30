import * as THREE from 'three';

/**
 * The road is a **closed, C1, periodic circuit** in the XZ plane.
 * `s` is metres travelled along the centerline; `roadPoint(s+L)=roadPoint(s)`
 * and `roadSlope(s+L)=roadSlope(s)` for `L = CIRCUIT_LENGTH`.
 *
 * `roadSlope(s)` is the analytic derivative of `roadX(s)`; the full centerline
 * tangent combines `roadSlope` (dx/ds) with `roadTangentZ` (dz/ds). Everything
 * is placed relative to `roadPoint`, so nothing has to exist beyond a short
 * window around the camera.
 */
export const ROAD = {
  halfWidth: 8,
  driveHalf: 5.2,
  ahead: 760,
  behind: 40,
  step: 4,
};

/** Closed circuit length; ~= SPEED_BASE * RACE_SECONDS (24 * 40 = 960). */
export const CIRCUIT_LENGTH = 960;

const TAU = Math.PI * 2;
const W = TAU / CIRCUIT_LENGTH;

// Closed C1 shape: ring + integer-harmonic chicanes/hairpins (C1, periodic).
const RING_X = 150;
const RING_Z = 120;
const CHICANE_X = 34; // smooth chicane amplitude (harmonic 2 in X)
const CHICANE_Z = 24; // hairpin amplitude (harmonic 3 in Z)
const CHICANE_PHASE = 0.6;

function wrap(s) {
  if (!Number.isFinite(s)) return 0;
  const L = CIRCUIT_LENGTH;
  let t = s % L;
  if (t < 0) t += L;
  return t;
}

/** Centerline X(s); periodic with period CIRCUIT_LENGTH. */
export function roadX(s) {
  const a = W * wrap(s);
  return (
    RING_X * Math.sin(a) +
    CHICANE_X * Math.sin(2 * a + CHICANE_PHASE) +
    0.5 * CHICANE_X * Math.sin(3 * a - CHICANE_PHASE)
  );
}

/** Centerline Z(s); periodic with period CIRCUIT_LENGTH (closed loop). */
export function roadZ(s) {
  const a = W * wrap(s);
  return (
    -RING_Z * Math.cos(a) +
    CHICANE_Z * Math.cos(2 * a + CHICANE_PHASE) +
    0.5 * CHICANE_Z * Math.cos(3 * a - CHICANE_PHASE)
  );
}

/** Analytic dx/ds; periodic with period CIRCUIT_LENGTH; matches roadX. */
export function roadSlope(s) {
  const a = W * wrap(s);
  return (
    RING_X * W * Math.cos(a) +
    2 * CHICANE_X * W * Math.cos(2 * a + CHICANE_PHASE) +
    1.5 * CHICANE_X * W * Math.cos(3 * a - CHICANE_PHASE)
  );
}

/** Analytic dz/ds; periodic with period CIRCUIT_LENGTH. */
export function roadTangentZ(s) {
  const a = W * wrap(s);
  return (
    RING_Z * W * Math.sin(a) +
    -2 * CHICANE_Z * W * Math.sin(2 * a + CHICANE_PHASE) +
    -1.5 * CHICANE_Z * W * Math.sin(3 * a - CHICANE_PHASE)
  );
}

/** Unit tangent in XZ. */
export function roadTangent(s, out = { x: 0, z: 0 }) {
  const tx = roadSlope(s);
  const tz = roadTangentZ(s);
  const inv = 1 / Math.hypot(tx, tz);
  out.x = tx * inv;
  out.z = tz * inv;
  return out;
}

/** Yaw for a mesh whose local forward is -Z. */
export function roadYaw(s) {
  const tx = roadSlope(s);
  const tz = roadTangentZ(s);
  const inv = 1 / Math.hypot(tx, tz);
  return Math.atan2(-tx * inv, -tz * inv);
}

const _point = new THREE.Vector3();

/** World position `offset` metres right of the center line at distance `s`. */
export function roadPoint(s, offset = 0, out = _point) {
  const tx = roadSlope(s);
  const tz = roadTangentZ(s);
  const inv = 1 / Math.hypot(tx, tz);
  // right normal n = (-tz, tx) for unit tangent
  const nx = -tz * inv;
  const nz = tx * inv;
  return out.set(
    roadX(s) + offset * nx,
    0,
    roadZ(s) + offset * nz,
  );
}

/** Sample index `s`, wrapping into the closed circuit. */
export function circuitS(s) {
  return wrap(s);
}

const STRIP_SAMPLES = Math.ceil((ROAD.ahead + ROAD.behind) / ROAD.step) + 1;

const DASH_PERIOD = 9;
const DASH_LENGTH = 4.5;
const DASH_SLOTS = Math.ceil((ROAD.ahead + ROAD.behind) / DASH_PERIOD) + 2;

function makeStripGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(STRIP_SAMPLES * 2 * 3);
  const normals = new Float32Array(STRIP_SAMPLES * 2 * 3);
  for (let i = 0; i < STRIP_SAMPLES * 2; i++) normals[i * 3 + 1] = 1;

  const index = [];
  for (let i = 0; i < STRIP_SAMPLES - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

function fillStrip(geometry, base, offset, width) {
  const positions = geometry.attributes.position.array;
  const half = width / 2;

  for (let i = 0; i < STRIP_SAMPLES; i++) {
    const s = base + i * ROAD.step;
    const tx = roadSlope(s);
    const tz = roadTangentZ(s);
    const inv = 1 / Math.hypot(tx, tz);
    const nx = -tz * inv;
    const nz = tx * inv;
    const cx = roadX(s) + offset * nx;
    const cz = roadZ(s) + offset * nz;

    const o = i * 6;
    positions[o] = cx - nx * half;
    positions[o + 1] = 0;
    positions[o + 2] = cz - nz * half;
    positions[o + 3] = cx + nx * half;
    positions[o + 4] = 0;
    positions[o + 5] = cz + nz * half;
  }

  geometry.attributes.position.needsUpdate = true;
}

function makeDashGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(DASH_SLOTS * 4 * 3);
  const normals = new Float32Array(DASH_SLOTS * 4 * 3);
  for (let i = 0; i < DASH_SLOTS * 4; i++) normals[i * 3 + 1] = 1;

  const index = [];
  for (let i = 0; i < DASH_SLOTS; i++) {
    const a = i * 4;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

function writeDash(positions, o, s0, s1, width) {
  const half = width / 2;

  const tx0 = roadSlope(s0);
  const tz0 = roadTangentZ(s0);
  const inv0 = 1 / Math.hypot(tx0, tz0);
  const nx0 = -tz0 * inv0;
  const nz0 = tx0 * inv0;
  const cx0 = roadX(s0);
  const cz0 = roadZ(s0);

  const tx1 = roadSlope(s1);
  const tz1 = roadTangentZ(s1);
  const inv1 = 1 / Math.hypot(tx1, tz1);
  const nx1 = -tz1 * inv1;
  const nz1 = tx1 * inv1;
  const cx1 = roadX(s1);
  const cz1 = roadZ(s1);

  const y = 0.02;
  // left start, right start, left end, right end
  positions[o] = cx0 - nx0 * half;
  positions[o + 1] = y;
  positions[o + 2] = cz0 - nz0 * half;
  positions[o + 3] = cx0 + nx0 * half;
  positions[o + 4] = y;
  positions[o + 5] = cz0 + nz0 * half;
  positions[o + 6] = cx1 - nx1 * half;
  positions[o + 7] = y;
  positions[o + 8] = cz1 - nz1 * half;
  positions[o + 9] = cx1 + nx1 * half;
  positions[o + 10] = y;
  positions[o + 11] = cz1 + nz1 * half;
}

export const ROAD_COLORS = {
  asphalt: 0x4a4f63,
  edge: 0x00e5ff,
  dash: 0xfff4d6,
  duskAsphalt: 0x3d4560,
  duskEdge: 0x7ef3ff,
  duskDash: 0xfff0cc,
};

export function createRoad(scene) {
  const asphaltGeo = makeStripGeometry();
  const edgeLeftGeo = makeStripGeometry();
  const edgeRightGeo = makeStripGeometry();
  const dashGeo = makeDashGeometry();

  const asphalt = new THREE.Mesh(
    asphaltGeo,
    new THREE.MeshStandardMaterial({ color: ROAD_COLORS.asphalt, roughness: 0.9, metalness: 0.02 }),
  );

  const edgeMaterial = new THREE.MeshBasicMaterial({ color: ROAD_COLORS.edge, toneMapped: false });
  const edgeLeft = new THREE.Mesh(edgeLeftGeo, edgeMaterial);
  const edgeRight = new THREE.Mesh(edgeRightGeo, edgeMaterial);
  for (const edge of [edgeLeft, edgeRight]) edge.position.y = 0.014;

  const dashes = new THREE.Mesh(
    dashGeo,
    new THREE.MeshBasicMaterial({ color: ROAD_COLORS.dash, toneMapped: false }),
  );

  for (const mesh of [asphalt, edgeLeft, edgeRight, dashes]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  let lastChunk = NaN;

  function update(s) {
    // Rebuild only at chunk boundary using chunk-quantized chunkS; deterministic.
    const chunkS = Math.floor(((s - ROAD.behind) / ROAD.step)) * ROAD.step;
    if (chunkS === lastChunk) return;
    lastChunk = chunkS;

    const base = chunkS;

    fillStrip(asphaltGeo, base, 0, ROAD.halfWidth * 2);
    fillStrip(edgeLeftGeo, base, -(ROAD.halfWidth - 0.55), 0.3);
    fillStrip(edgeRightGeo, base, ROAD.halfWidth - 0.55, 0.3);

    const windowEnd = base + ROAD.ahead + ROAD.behind;
    const positions = dashGeo.attributes.position.array;
    let count = 0;
    let s0 = Math.ceil(base / DASH_PERIOD) * DASH_PERIOD;
    while (count < DASH_SLOTS && s0 + DASH_LENGTH <= windowEnd) {
      writeDash(positions, count * 12, s0, s0 + DASH_LENGTH, 0.3);
      s0 += DASH_PERIOD;
      count++;
    }
    dashGeo.setDrawRange(0, count * 6);
    dashGeo.attributes.position.needsUpdate = true;
  }

  function setMode(mode) {
    const dusk = mode === 'dusk';
    asphalt.material.color.setHex(dusk ? ROAD_COLORS.duskAsphalt : ROAD_COLORS.asphalt);
    edgeMaterial.color.setHex(dusk ? ROAD_COLORS.duskEdge : ROAD_COLORS.edge);
    dashes.material.color.setHex(dusk ? ROAD_COLORS.duskDash : ROAD_COLORS.dash);
  }

  function reset() {
    lastChunk = NaN;
    update(0);
  }

  update(0);

  return { update, reset, setMode, get chunkS() { return lastChunk; } };
}
