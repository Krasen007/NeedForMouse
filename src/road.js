import * as THREE from 'three';

import { hash } from './rand.js';

export const ROAD = {
  halfWidth: 8,
  driveHalf: 5.2,
  ahead: 760,
  behind: 40,
  step: 4,
};

export const CIRCUIT_LENGTH = 960;

const TAU = Math.PI * 2;

const DEFAULT_MAP = makeMapConfig(1);
let activeMap = DEFAULT_MAP;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function makeMapConfig(seed = 1) {
  const s = Number.isFinite(seed) ? seed : 1;
  const ringX = 136 + hash(s + 11) * 34;
  const ringZ = 104 + hash(s + 13) * 34;
  const chicaneX = 24 + hash(s + 17) * 20;
  const chicaneZ = 16 + hash(s + 19) * 20;
  const phaseA = hash(s + 23) * TAU;
  const phaseB = hash(s + 29) * TAU;
  const phaseC = hash(s + 31) * TAU;
  const h3x = 0.3 + hash(s + 37) * 0.5;
  const h3z = 0.3 + hash(s + 41) * 0.5;
  const branchA = 0.16 + hash(s + 43) * 0.1;
  const branchB = 0.5 + hash(s + 47) * 0.1;
  const branchC = 0.78 + hash(s + 53) * 0.08;
  return {
    seed: s,
    length: CIRCUIT_LENGTH,
    w: TAU / CIRCUIT_LENGTH,
    ringX, ringZ, chicaneX, chicaneZ,
    phaseA, phaseB, phaseC,
    h3x, h3z,
    branches: [branchA, branchB, branchC].map((t, i) => {
      const center = wrapS(t * CIRCUIT_LENGTH, CIRCUIT_LENGTH);
      const len = 72 + hash(s + 61 + i) * 28;
      const side = hash(s + 71 + i) > 0.5 ? 1 : -1;
      const amp = 2.2 + hash(s + 79 + i) * 1.2;
      return { center, len, side, amp };
    }),
  };
}

export function setActiveMapConfig(config) {
  activeMap = config && Number.isFinite(config.length) ? config : DEFAULT_MAP;
  return activeMap;
}

export function getActiveMapConfig() { return activeMap; }

function wrapS(s, L = activeMap.length) {
  if (!Number.isFinite(s)) return 0;
  let t = s % L;
  if (t < 0) t += L;
  return t;
}

export function branchInfoAt(s, map = activeMap) {
  const ss = wrapS(s, map.length);
  let best = null;
  for (const b of map.branches) {
    const half = b.len / 2;
    const d = signedDist(ss, b.center, map.length);
    const ad = Math.abs(d);
    if (ad > half) continue;
    const t = (d + half) / b.len;
    const env = Math.sin(t * Math.PI);
    if (!best || env > best.env) best = { ...b, d, t, env };
  }
  return best;
}

export function extraDriveHalfAt(s, map = activeMap) {
  const b = branchInfoAt(s, map);
  if (!b) return 0;
  return b.env * 2.6;
}

function branchOffset() { return 0; }
function branchSlope() { return 0; }

function signedDist(s, center, L) {
  let d = s - center;
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}

function baseX(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    map.ringX * Math.sin(a) +
    map.chicaneX * Math.sin(2 * a + map.phaseA) +
    map.h3x * map.chicaneX * Math.sin(3 * a - map.phaseB) +
    0.22 * map.chicaneX * Math.sin(4 * a + map.phaseC)
  );
}

function baseZ(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    -map.ringZ * Math.cos(a) +
    map.chicaneZ * Math.cos(2 * a + map.phaseA) +
    map.h3z * map.chicaneZ * Math.cos(3 * a - map.phaseC) +
    0.22 * map.chicaneZ * Math.sin(4 * a - map.phaseB)
  );
}

function baseSlopeX(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    map.ringX * map.w * Math.cos(a) +
    2 * map.chicaneX * map.w * Math.cos(2 * a + map.phaseA) +
    3 * map.h3x * map.chicaneX * map.w * Math.cos(3 * a - map.phaseB) +
    0.88 * map.chicaneX * map.w * Math.cos(4 * a + map.phaseC)
  );
}

function baseSlopeZ(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    map.ringZ * map.w * Math.sin(a) +
    -2 * map.chicaneZ * map.w * Math.sin(2 * a + map.phaseA) +
    -3 * map.h3z * map.chicaneZ * map.w * Math.sin(3 * a - map.phaseC) +
    0.88 * map.chicaneZ * map.w * Math.cos(4 * a - map.phaseB)
  );
}

export function roadX(s) {
  const ss = wrapS(s);
  const tx = baseSlopeX(ss);
  const tz = baseSlopeZ(ss);
  const inv = 1 / Math.hypot(tx, tz);
  const nx = -tz * inv;
  return baseX(ss) + branchOffset(ss) * nx;
}

export function roadZ(s) {
  const ss = wrapS(s);
  const tx = baseSlopeX(ss);
  const tz = baseSlopeZ(ss);
  const inv = 1 / Math.hypot(tx, tz);
  const nz = tx * inv;
  return baseZ(ss) + branchOffset(ss) * nz;
}

export function roadSlope(s) {
  const eps = 0.5;
  return (roadX(s + eps) - roadX(s - eps)) / (2 * eps);
}

export function roadTangentZ(s) {
  const eps = 0.5;
  return (roadZ(s + eps) - roadZ(s - eps)) / (2 * eps);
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

export function circuitS(s) {
  return wrapS(s);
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
  let map = activeMap;
  const asphaltGeo = makeStripGeometry();
  const edgeLeftGeo = makeStripGeometry();
  const edgeRightGeo = makeStripGeometry();
  const dashGeo = makeDashGeometry();
  const choiceGeoL = makeDashGeometry();
  const choiceGeoR = makeDashGeometry();
  const islandGeo = makeDashGeometry();
  const arrowGeo = makeDashGeometry();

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
  const choiceMat = new THREE.MeshBasicMaterial({ color: 0xff8fab, toneMapped: false, transparent: true, opacity: 0.95 });
  const choiceL = new THREE.Mesh(choiceGeoL, choiceMat.clone());
  const choiceR = new THREE.Mesh(choiceGeoR, choiceMat.clone());
  choiceL.material.color.setHex(0x7cf3ff);
  choiceR.material.color.setHex(0xffd166);
  for (const m of [choiceL, choiceR]) { m.position.y = 0.018; m.frustumCulled = false; scene.add(m); }

  const islands = new THREE.Mesh(islandGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.9 }));
  islands.position.y = 0.016;
  islands.frustumCulled = false;
  scene.add(islands);

  const arrows = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xfff06a, toneMapped: false, transparent: true, opacity: 0.98 }));
  arrows.position.y = 0.024;
  arrows.frustumCulled = false;
  scene.add(arrows);

  for (const mesh of [asphalt, edgeLeft, edgeRight, dashes]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  let lastChunk = NaN;

  function update(s) {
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

    const lPos = choiceGeoL.attributes.position.array;
    const rPos = choiceGeoR.attributes.position.array;
    const iPos = islandGeo.attributes.position.array;
    const aPos = arrowGeo.attributes.position.array;
    let lc = 0;
    let rc = 0;
    let ic = 0;
    let ac = 0;
    const branches = map?.branches || [];
    for (const b of branches) {
      const start = b.center - b.len * 0.45;
      const end = b.center + b.len * 0.45;
      for (let ss = start; ss < end && lc < DASH_SLOTS && rc < DASH_SLOTS; ss += 10) {
        const t = (ss - start) / Math.max(1, end - start);
        const wig = Math.sin(t * Math.PI) * b.amp * 0.55;
        const off = b.side * (1.2 + wig);
        const len = 4.2;
        const sA = ss;
        const sB = ss + len;
        if (sB < base - 10 || sA > windowEnd + 10) continue;
        const txA = roadSlope(sA), tzA = roadTangentZ(sA), invA = 1 / Math.hypot(txA, tzA), nxA = -tzA * invA, nzA = txA * invA;
        const txB = roadSlope(sB), tzB = roadTangentZ(sB), invB = 1 / Math.hypot(txB, tzB), nxB = -tzB * invB, nzB = txB * invB;
        const cxA = roadX(sA) + nxA * off, czA = roadZ(sA) + nzA * off;
        const cxB = roadX(sB) + nxB * off, czB = roadZ(sB) + nzB * off;
        const opp = -off * 0.55;
        const oxA = roadX(sA) + nxA * opp, ozA = roadZ(sA) + nzA * opp;
        const oxB = roadX(sB) + nxB * opp, ozB = roadZ(sB) + nzB * opp;
        const targetPos = off > 0 ? rPos : lPos;
        const idx = off > 0 ? rc++ : lc++;
        const o = idx * 12;
        targetPos[o] = cxA - nxA * 0.22; targetPos[o + 1] = 0.03; targetPos[o + 2] = czA - nzA * 0.22;
        targetPos[o + 3] = cxA + nxA * 0.22; targetPos[o + 4] = 0.03; targetPos[o + 5] = czA + nzA * 0.22;
        targetPos[o + 6] = cxB - nxB * 0.22; targetPos[o + 7] = 0.03; targetPos[o + 8] = czB - nzB * 0.22;
        targetPos[o + 9] = cxB + nxB * 0.22; targetPos[o + 10] = 0.03; targetPos[o + 11] = czB + nzB * 0.22;
        const hintPos = off > 0 ? lPos : rPos;
        const hidx = off > 0 ? lc++ : rc++;
        if (hidx < DASH_SLOTS) {
          const ho = hidx * 12;
          hintPos[ho] = oxA - nxA * 0.14; hintPos[ho + 1] = 0.028; hintPos[ho + 2] = ozA - nzA * 0.14;
          hintPos[ho + 3] = oxA + nxA * 0.14; hintPos[ho + 4] = 0.028; hintPos[ho + 5] = ozA + nzA * 0.14;
          hintPos[ho + 6] = oxB - nxB * 0.14; hintPos[ho + 7] = 0.028; hintPos[ho + 8] = ozB - nzB * 0.14;
          hintPos[ho + 9] = oxB + nxB * 0.14; hintPos[ho + 10] = 0.028; hintPos[ho + 11] = ozB + nzB * 0.14;
        }
      }

      const entryS = start + b.len * 0.12;
      const exitS = end - b.len * 0.12;
      for (const [markS, isEntry] of [[entryS, true], [exitS, false]]) {
        if (markS < base - 20 || markS > windowEnd + 20) continue;
        const tx = roadSlope(markS), tz = roadTangentZ(markS), inv = 1 / Math.hypot(tx, tz), nx = -tz * inv, nz = tx * inv;
        const cx = roadX(markS), cz = roadZ(markS);
        const islandOff = b.side * 0.55;
        const islandHalf = 0.38;
        const i0 = markS - 2.2, i1 = markS + 2.2;
        const tx0 = roadSlope(i0), tz0 = roadTangentZ(i0), inv0 = 1 / Math.hypot(tx0, tz0), nx0 = -tz0 * inv0, nz0 = tx0 * inv0;
        const tx1 = roadSlope(i1), tz1 = roadTangentZ(i1), inv1 = 1 / Math.hypot(tx1, tz1), nx1 = -tz1 * inv1, nz1 = tx1 * inv1;
        const c0x = roadX(i0) + nx0 * islandOff, c0z = roadZ(i0) + nz0 * islandOff;
        const c1x = roadX(i1) + nx1 * islandOff, c1z = roadZ(i1) + nz1 * islandOff;
        if (ic < DASH_SLOTS) {
          const io = ic++ * 12;
          iPos[io] = c0x - nx0 * islandHalf; iPos[io + 1] = 0.022; iPos[io + 2] = c0z - nz0 * islandHalf;
          iPos[io + 3] = c0x + nx0 * islandHalf; iPos[io + 4] = 0.022; iPos[io + 5] = c0z + nz0 * islandHalf;
          iPos[io + 6] = c1x - nx1 * islandHalf; iPos[io + 7] = 0.022; iPos[io + 8] = c1z - nz1 * islandHalf;
          iPos[io + 9] = c1x + nx1 * islandHalf; iPos[io + 10] = 0.022; iPos[io + 11] = c1z + nz1 * islandHalf;
        }

        const arrowOff = b.side * (isEntry ? 2.1 : 1.4);
        const dir = isEntry ? 1 : 1;
        const a0 = markS - 1.2 * dir;
        const a1 = markS + 1.8 * dir;
        const atx0 = roadSlope(a0), atz0 = roadTangentZ(a0), ainv0 = 1 / Math.hypot(atx0, atz0), anx0 = -atz0 * ainv0, anz0 = atx0 * ainv0;
        const atx1 = roadSlope(a1), atz1 = roadTangentZ(a1), ainv1 = 1 / Math.hypot(atx1, atz1), anx1 = -atz1 * ainv1, anz1 = atx1 * ainv1;
        const ax0 = roadX(a0) + anx0 * arrowOff, az0 = roadZ(a0) + anz0 * arrowOff;
        const ax1 = roadX(a1) + anx1 * arrowOff, az1 = roadZ(a1) + anz1 * arrowOff;
        if (ac < DASH_SLOTS) {
          const ao = ac++ * 12;
          aPos[ao] = ax0 - anx0 * 0.2; aPos[ao + 1] = 0.03; aPos[ao + 2] = az0 - anz0 * 0.2;
          aPos[ao + 3] = ax0 + anx0 * 0.2; aPos[ao + 4] = 0.03; aPos[ao + 5] = az0 + anz0 * 0.2;
          aPos[ao + 6] = ax1 - anx1 * 0.55; aPos[ao + 7] = 0.03; aPos[ao + 8] = az1 - anz1 * 0.55;
          aPos[ao + 9] = ax1 + anx1 * 0.55; aPos[ao + 10] = 0.03; aPos[ao + 11] = az1 + anz1 * 0.55;
        }
      }
    }
    choiceGeoL.setDrawRange(0, lc * 6);
    choiceGeoR.setDrawRange(0, rc * 6);
    islandGeo.setDrawRange(0, ic * 6);
    arrowGeo.setDrawRange(0, ac * 6);
    choiceGeoL.attributes.position.needsUpdate = true;
    choiceGeoR.attributes.position.needsUpdate = true;
    islandGeo.attributes.position.needsUpdate = true;
    arrowGeo.attributes.position.needsUpdate = true;
  }

  function setMode(mode) {
    const dusk = mode === 'dusk';
    asphalt.material.color.setHex(dusk ? ROAD_COLORS.duskAsphalt : ROAD_COLORS.asphalt);
    edgeMaterial.color.setHex(dusk ? ROAD_COLORS.duskEdge : ROAD_COLORS.edge);
    dashes.material.color.setHex(dusk ? ROAD_COLORS.duskDash : ROAD_COLORS.dash);
  }

  function setMap(nextMap) {
    map = setActiveMapConfig(nextMap);
    lastChunk = NaN;
    update(0);
  }

  function reset(nextMap) {
    if (nextMap) map = setActiveMapConfig(nextMap);
    lastChunk = NaN;
    update(0);
  }

  update(0);

  return { update, reset, setMode, setMap, get chunkS() { return lastChunk; }, get map() { return map; } };
}
