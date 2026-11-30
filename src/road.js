import * as THREE from 'three';

/**
 * The road is an endless ribbon built from a smooth XZ center line.
 * `s` is metres travelled; every object in the game is placed relative to it,
 * so nothing has to exist beyond a short window around the camera.
 */
export const ROAD = {
  halfWidth: 8,
  driveHalf: 5.2,
  ahead: 760,
  behind: 40,
  step: 4,
};

export function roadX(s) {
  return (
    24 * Math.sin(s * 0.013 + 0.3) +
    6 * Math.sin(s * 0.037 + 1.9) +
    9 * Math.sin(s * 0.0055)
  );
}

export function roadSlope(s) {
  return (
    24 * 0.013 * Math.cos(s * 0.013 + 0.3) +
    6 * 0.037 * Math.cos(s * 0.037 + 1.9) +
    9 * 0.0055 * Math.cos(s * 0.0055)
  );
}

/** Yaw for a mesh whose local forward is -Z. */
export function roadYaw(s) {
  return Math.atan2(-roadSlope(s), 1);
}

const _point = new THREE.Vector3();

/** World position `offset` metres right of the center line at distance `s`. */
export function roadPoint(s, offset = 0, out = _point) {
  const slope = roadSlope(s);
  const inv = 1 / Math.hypot(slope, 1);
  return out.set(
    roadX(s) + offset * inv,
    0,
    -s + offset * slope * inv,
  );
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
    const slope = roadSlope(s);
    const inv = 1 / Math.hypot(slope, 1);
    const sx = inv;
    const sz = slope * inv;
    const cx = roadX(s) + offset * sx;
    const cz = -s + offset * sz;

    const o = i * 6;
    positions[o] = cx - sx * half;
    positions[o + 1] = 0;
    positions[o + 2] = cz - sz * half;
    positions[o + 3] = cx + sx * half;
    positions[o + 4] = 0;
    positions[o + 5] = cz + sz * half;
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

  const slope0 = roadSlope(s0);
  const inv0 = 1 / Math.hypot(slope0, 1);
  const sx0 = inv0;
  const sz0 = slope0 * inv0;
  const cx0 = roadX(s0);
  const cz0 = -s0;

  const slope1 = roadSlope(s1);
  const inv1 = 1 / Math.hypot(slope1, 1);
  const sx1 = inv1;
  const sz1 = slope1 * inv1;
  const cx1 = roadX(s1);
  const cz1 = -s1;

  const y = 0.02;
  // left start, right start, left end, right end
  positions[o] = cx0 - sx0 * half;
  positions[o + 1] = y;
  positions[o + 2] = cz0 - sz0 * half;
  positions[o + 3] = cx0 + sx0 * half;
  positions[o + 4] = y;
  positions[o + 5] = cz0 + sz0 * half;
  positions[o + 6] = cx1 - sx1 * half;
  positions[o + 7] = y;
  positions[o + 8] = cz1 - sz1 * half;
  positions[o + 9] = cx1 + sx1 * half;
  positions[o + 10] = y;
  positions[o + 11] = cz1 + sz1 * half;
}

export function createRoad(scene) {
  const asphaltGeo = makeStripGeometry();
  const edgeLeftGeo = makeStripGeometry();
  const edgeRightGeo = makeStripGeometry();
  const dashGeo = makeDashGeometry();

  const asphalt = new THREE.Mesh(
    asphaltGeo,
    new THREE.MeshStandardMaterial({ color: 0x262738, roughness: 0.94, metalness: 0.04 }),
  );

  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0x45e6ff, toneMapped: false });
  const edgeLeft = new THREE.Mesh(edgeLeftGeo, edgeMaterial);
  const edgeRight = new THREE.Mesh(edgeRightGeo, edgeMaterial);
  for (const edge of [edgeLeft, edgeRight]) edge.position.y = 0.012;

  const dashes = new THREE.Mesh(
    dashGeo,
    new THREE.MeshBasicMaterial({ color: 0xffe9b8, toneMapped: false }),
  );

  for (const mesh of [asphalt, edgeLeft, edgeRight, dashes]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  let lastBase = NaN;

  function update(s) {
    const base = Math.floor((s - ROAD.behind) / ROAD.step) * ROAD.step;
    if (base === lastBase) return;
    lastBase = base;

    fillStrip(asphaltGeo, base, 0, ROAD.halfWidth * 2);
    fillStrip(edgeLeftGeo, base, -(ROAD.halfWidth - 0.55), 0.26);
    fillStrip(edgeRightGeo, base, ROAD.halfWidth - 0.55, 0.26);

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

  update(0);

  return { update };
}
