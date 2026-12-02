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
  const dir = hash(s + 15) > 0.5 ? 1 : -1;
  const ringX = (145 + hash(s + 11) * 55) * dir;
  const ringZ = 120 + hash(s + 13) * 55;
  const chicaneX = 18 + hash(s + 17) * 18;
  const chicaneZ = 16 + hash(s + 19) * 18;
  const phaseA = hash(s + 23) * TAU;
  const phaseB = hash(s + 29) * TAU;
  const phaseC = hash(s + 31) * TAU;
  const h3x = 0.2 + hash(s + 37) * 0.25;
  const h3z = 0.2 + hash(s + 41) * 0.25;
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
      const len = 84 + hash(s + 61 + i) * 28;
      const side = hash(s + 71 + i) > 0.5 ? 1 : -1;
      const amp = 2.4;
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

export function shortcutCenterAt(s, map = activeMap) {
  const b = branchInfoAt(s, map);
  if (!b) return null;
  return {
    offset: b.side * (ROAD.driveHalf + b.env * 2.4),
    side: b.side,
    env: b.env,
    halfWidth: 2.6,
  };
}

export function isOnShortcut(s, offset, map = activeMap) {
  const b = branchInfoAt(s, map);
  if (!b || b.env < 0.12) return false;
  if (!Number.isFinite(offset)) return false;
  return Math.sign(offset) === b.side && Math.abs(offset) > ROAD.driveHalf - 0.3;
}

export function splitIslandAt(s, map = activeMap) {
  const b = branchInfoAt(s, map);
  if (!b || b.env < 0.28) return null;
  // Physical median/grass gap between main asphalt lane and gravel shortcut
  return { center: b.side * (ROAD.driveHalf - 0.5), halfWidth: 0.65 * b.env, side: b.side, env: b.env };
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
    0.12 * map.chicaneX * Math.sin(4 * a + map.phaseC)
  );
}

function baseZ(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    -map.ringZ * Math.cos(a) +
    map.chicaneZ * Math.cos(2 * a + map.phaseA) +
    map.h3z * map.chicaneZ * Math.cos(3 * a - map.phaseC) +
    0.12 * map.chicaneZ * Math.sin(4 * a - map.phaseB)
  );
}

function baseSlopeX(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    map.ringX * map.w * Math.cos(a) +
    2 * map.chicaneX * map.w * Math.cos(2 * a + map.phaseA) +
    3 * map.h3x * map.chicaneX * map.w * Math.cos(3 * a - map.phaseB) +
    0.48 * map.chicaneX * map.w * Math.cos(4 * a + map.phaseC)
  );
}

function baseSlopeZ(s, map = activeMap) {
  const a = map.w * wrapS(s, map.length);
  return (
    map.ringZ * map.w * Math.sin(a) +
    -2 * map.chicaneZ * map.w * Math.sin(2 * a + map.phaseA) +
    -3 * map.h3z * map.chicaneZ * map.w * Math.sin(3 * a - map.phaseC) +
    0.48 * map.chicaneZ * map.w * Math.cos(4 * a - map.phaseB)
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
const DASH_SLOTS = Math.ceil((ROAD.ahead + ROAD.behind) / DASH_PERIOD) + 2;
const LANE_ARROW_SLOTS = 27;
const LANE_ARROW_SPACING = 88;
const SIDEWALK_STEP = 9;
const SIDEWALK_POOL = Math.ceil((ROAD.ahead + ROAD.behind) / SIDEWALK_STEP) * 2 + 8;

function makeStripGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(STRIP_SAMPLES * 2 * 3);
  const normals = new Float32Array(STRIP_SAMPLES * 2 * 3);
  const uvs = new Float32Array(STRIP_SAMPLES * 2 * 2);
  for (let i = 0; i < STRIP_SAMPLES * 2; i++) normals[i * 3 + 1] = 1;

  const index = [];
  for (let i = 0; i < STRIP_SAMPLES - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

function fillStrip(geometry, base, offset, width) {
  const positions = geometry.attributes.position.array;
  const uvs = geometry.attributes.uv.array;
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

    const uo = i * 4;
    const vCoord = s * 0.08;
    uvs[uo] = 0;
    uvs[uo + 1] = vCoord;
    uvs[uo + 2] = 1;
    uvs[uo + 3] = vCoord;
  }

  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.uv.needsUpdate = true;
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

function writeLaneArrow(positions, idx, sCenter, lateral) {
  const y = 0.03;
  let slot = idx;

  const quad = (sA, latA, wA, sB, latB, wB) => {
    const txA = roadSlope(sA);
    const tzA = roadTangentZ(sA);
    const invA = 1 / Math.hypot(txA, tzA);
    const nxA = -tzA * invA;
    const nzA = txA * invA;
    const txB = roadSlope(sB);
    const tzB = roadTangentZ(sB);
    const invB = 1 / Math.hypot(txB, tzB);
    const nxB = -tzB * invB;
    const nzB = txB * invB;
    const ax = roadX(sA) + nxA * latA;
    const az = roadZ(sA) + nzA * latA;
    const bx = roadX(sB) + nxB * latB;
    const bz = roadZ(sB) + nzB * latB;
    const o = slot * 12;
    positions[o] = ax - nxA * wA;
    positions[o + 1] = y;
    positions[o + 2] = az - nzA * wA;
    positions[o + 3] = ax + nxA * wA;
    positions[o + 4] = y;
    positions[o + 5] = az + nzA * wA;
    positions[o + 6] = bx - nxB * wB;
    positions[o + 7] = y;
    positions[o + 8] = bz - nzB * wB;
    positions[o + 9] = bx + nxB * wB;
    positions[o + 10] = y;
    positions[o + 11] = bz + nzB * wB;
    slot++;
  };

  quad(sCenter - 2.4, lateral, 0.15, sCenter - 0.2, lateral, 0.15);
  quad(sCenter - 0.2, lateral - 0.52, 0.18, sCenter + 1.2, lateral, 0.03);
  quad(sCenter - 0.2, lateral + 0.52, 0.18, sCenter + 1.2, lateral, 0.03);
}

export const ROAD_COLORS = {
  asphalt: 0x353947,
  edge: 0x00e5ff,
  dash: 0xfff4d6,
  centerLine: 0xffc23d,
  shoulder: 0xf4f8ff,
  curb: 0x8a94a6,
  duskAsphalt: 0x262d42,
  duskEdge: 0x7ef3ff,
  duskDash: 0xfff0cc,
  duskCenterLine: 0xffd166,
  duskShoulder: 0xdff2ff,
  duskCurb: 0x39465c,
};

function makeWetAsphaltTextures() {
  if (typeof document === 'undefined') return { map: null, roughnessMap: null, bumpMap: null };
  const w = 256;
  const h = 256;
  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const actx = albedo.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rctx = rough.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d');
  if (!actx || !rctx || !bctx) return { map: null, roughnessMap: null, bumpMap: null };

  actx.fillStyle = '#363b4a';
  actx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#585858';
  rctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 54; i++) {
    const x = hash(i + 101) * w;
    const rw = 7 + hash(i + 202) * 38;
    const y = hash(i + 303) * h;
    const rh = 55 + hash(i + 404) * 150;
    const isWet = hash(i + 505) > 0.34;

    actx.fillStyle = isWet ? 'rgba(10, 14, 24, 0.42)' : 'rgba(106, 116, 138, 0.16)';
    actx.fillRect(x, y, rw, rh);
    actx.fillRect(x, y - h, rw, rh);

    rctx.fillStyle = isWet ? 'rgba(4, 4, 4, 0.88)' : 'rgba(150, 150, 150, 0.4)';
    rctx.fillRect(x, y, rw, rh);
    rctx.fillRect(x, y - h, rw, rh);

    bctx.fillStyle = isWet ? 'rgba(48, 48, 48, 0.55)' : 'rgba(138, 138, 138, 0.32)';
    bctx.fillRect(x, y, rw, rh);
    bctx.fillRect(x, y - h, rw, rh);

    if (isWet) {
      actx.fillStyle = 'rgba(150, 196, 235, 0.10)';
      actx.fillRect(x + rw * 0.18, y, Math.max(1, rw * 0.16), rh);
    }
  }

  for (let i = 0; i < 760; i++) {
    const gx = hash(i * 3 + 11) * w;
    const gy = hash(i * 3 + 17) * h;
    const bright = hash(i * 3 + 23) > 0.5;
    actx.fillStyle = bright ? 'rgba(255,255,255,0.075)' : 'rgba(0,0,0,0.1)';
    actx.fillRect(gx, gy, 2, 2);
    bctx.fillStyle = bright ? 'rgba(210,210,210,0.35)' : 'rgba(70,70,70,0.32)';
    bctx.fillRect(gx, gy, 2, 2);
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;
  return { map, roughnessMap, bumpMap };
}

export function createRoad(scene) {
  let map = activeMap;
  const asphaltGeo = makeStripGeometry();
  const edgeLeftGeo = makeStripGeometry();
  const edgeRightGeo = makeStripGeometry();
  const centerLeftGeo = makeStripGeometry();
  const centerRightGeo = makeStripGeometry();
  const shoulderLeftGeo = makeStripGeometry();
  const shoulderRightGeo = makeStripGeometry();
  const choiceGeoL = makeDashGeometry();
  const choiceGeoR = makeDashGeometry();
  const gravelGeo = makeDashGeometry();
  const islandGeo = makeDashGeometry();
  const arrowGeo = makeDashGeometry();
  const laneArrowGeo = makeDashGeometry();

  const wetTex = makeWetAsphaltTextures();
  const asphalt = new THREE.Mesh(
    asphaltGeo,
    new THREE.MeshPhysicalMaterial({
      color: ROAD_COLORS.asphalt,
      map: wetTex.map,
      roughnessMap: wetTex.roughnessMap,
      bumpMap: wetTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.88,
      clearcoatRoughness: 0.10,
      envMapIntensity: 1.65,
    }),
  );
  asphalt.receiveShadow = true;

  const edgeMaterial = new THREE.MeshBasicMaterial({ color: ROAD_COLORS.edge, toneMapped: false });
  const edgeLeft = new THREE.Mesh(edgeLeftGeo, edgeMaterial);
  const edgeRight = new THREE.Mesh(edgeRightGeo, edgeMaterial);
  for (const edge of [edgeLeft, edgeRight]) edge.position.y = 0.014;

  const centerLineMat = new THREE.MeshBasicMaterial({ color: ROAD_COLORS.centerLine, toneMapped: false });
  const centerLeft = new THREE.Mesh(centerLeftGeo, centerLineMat);
  const centerRight = new THREE.Mesh(centerRightGeo, centerLineMat.clone());
  for (const line of [centerLeft, centerRight]) line.position.y = 0.016;

  const shoulderMat = new THREE.MeshBasicMaterial({ color: ROAD_COLORS.shoulder, toneMapped: false, transparent: true, opacity: 0.9 });
  const shoulderLeft = new THREE.Mesh(shoulderLeftGeo, shoulderMat);
  const shoulderRight = new THREE.Mesh(shoulderRightGeo, shoulderMat.clone());
  for (const line of [shoulderLeft, shoulderRight]) line.position.y = 0.015;

  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xc9ae7e, roughness: 0.96, metalness: 0.02 });
  const gravelMesh = new THREE.Mesh(gravelGeo, gravelMat);
  gravelMesh.position.y = 0.01;
  gravelMesh.frustumCulled = false;
  scene.add(gravelMesh);

  const choiceMat = new THREE.MeshBasicMaterial({ color: 0xff8fab, toneMapped: false, transparent: true, opacity: 0.95 });
  const choiceL = new THREE.Mesh(choiceGeoL, choiceMat.clone());
  const choiceR = new THREE.Mesh(choiceGeoR, choiceMat.clone());
  choiceL.material.color.setHex(0x7cf3ff);
  choiceR.material.color.setHex(0xffd166);
  for (const m of [choiceL, choiceR]) { m.position.y = 0.018; m.frustumCulled = false; scene.add(m); }

  const islands = new THREE.Mesh(islandGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.94 }));
  islands.position.y = 0.022;
  islands.frustumCulled = false;
  scene.add(islands);

  const arrows = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0x00f5ff, toneMapped: false, transparent: true, opacity: 0.98 }));
  arrows.position.y = 0.028;
  arrows.frustumCulled = false;
  scene.add(arrows);

  const laneArrows = new THREE.Mesh(
    laneArrowGeo,
    new THREE.MeshBasicMaterial({ color: 0xf8fbff, toneMapped: false, transparent: true, opacity: 0.9 }),
  );
  laneArrows.position.y = 0.027;
  laneArrows.frustumCulled = false;
  scene.add(laneArrows);

  const curbGeometry = new THREE.BoxGeometry(0.55, 0.24, SIDEWALK_STEP - 0.9);
  curbGeometry.translate(0, 0.12, 0);
  const curbMaterial = new THREE.MeshStandardMaterial({
    color: ROAD_COLORS.curb,
    roughness: 0.82,
    metalness: 0.05,
    emissive: 0x0a1520,
    emissiveIntensity: 0.35,
  });
  const sidewalk = new THREE.InstancedMesh(curbGeometry, curbMaterial, SIDEWALK_POOL);
  sidewalk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sidewalk.count = 0;
  sidewalk.frustumCulled = false;
  sidewalk.receiveShadow = true;
  scene.add(sidewalk);

  // 3D raised split island curbs + glowing gore bollards for explicit entrance/exit geometry
  const curbSlotMax = 64;
  const curbGeo = new THREE.BoxGeometry(0.95, 0.22, 3.6);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.5, metalness: 0.1, emissive: 0x440822, emissiveIntensity: 0.6 });
  const curbs = new THREE.InstancedMesh(curbGeo, curbMat, curbSlotMax);
  curbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  curbs.frustumCulled = false;
  curbs.count = 0;
  scene.add(curbs);

  const bollardMax = 24;
  const bollardGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.85, 8);
  bollardGeo.translate(0, 0.425, 0);
  const bollardMat = new THREE.MeshBasicMaterial({ color: 0xfff06a, toneMapped: false });
  const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardMax);
  bollards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bollards.frustumCulled = false;
  bollards.count = 0;
  scene.add(bollards);
  const _dummy = new THREE.Object3D();

  for (const mesh of [asphalt, edgeLeft, edgeRight, centerLeft, centerRight, shoulderLeft, shoulderRight]) {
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
    fillStrip(centerLeftGeo, base, -0.19, 0.12);
    fillStrip(centerRightGeo, base, 0.19, 0.12);
    fillStrip(shoulderLeftGeo, base, -(ROAD.driveHalf + 0.45), 0.17);
    fillStrip(shoulderRightGeo, base, ROAD.driveHalf + 0.45, 0.17);

    const windowEnd = base + ROAD.ahead + ROAD.behind;
    const laneArrowPositions = laneArrowGeo.attributes.position.array;
    let laneArrowCount = 0;
    let arrowS = Math.ceil((base + 24) / LANE_ARROW_SPACING) * LANE_ARROW_SPACING;
    while (laneArrowCount + 3 <= LANE_ARROW_SLOTS && arrowS < windowEnd) {
      if (!branchInfoAt(arrowS)) {
        writeLaneArrow(laneArrowPositions, laneArrowCount, arrowS, 2.6);
        laneArrowCount += 3;
      }
      arrowS += LANE_ARROW_SPACING;
    }
    laneArrowGeo.setDrawRange(0, laneArrowCount * 6);
    laneArrowGeo.attributes.position.needsUpdate = true;

    const lPos = choiceGeoL.attributes.position.array;
    const rPos = choiceGeoR.attributes.position.array;
    const gPos = gravelGeo.attributes.position.array;
    const iPos = islandGeo.attributes.position.array;
    const aPos = arrowGeo.attributes.position.array;
    let lc = 0;
    let rc = 0;
    let gc = 0;
    let ic = 0;
    let ac = 0;
    let curbCount = 0;
    let bollardCount = 0;

    function pushQuad(arr, idx, x0, z0, nx0, nz0, w0, x1, z1, nx1, nz1, w1, y) {
      const o = idx * 12;
      arr[o] = x0 - nx0 * w0; arr[o + 1] = y; arr[o + 2] = z0 - nz0 * w0;
      arr[o + 3] = x0 + nx0 * w0; arr[o + 4] = y; arr[o + 5] = z0 + nz0 * w0;
      arr[o + 6] = x1 - nx1 * w1; arr[o + 7] = y; arr[o + 8] = z1 - nz1 * w1;
      arr[o + 9] = x1 + nx1 * w1; arr[o + 10] = y; arr[o + 11] = z1 + nz1 * w1;
    }

    function pushChevron(sCenter, latOffset, wingHalf = 0.95, len = 2.6, skew = 0) {
      if (ac + 2 > DASH_SLOTS) return;
      const sBack = sCenter - len * 0.5;
      const sTip = sCenter + len * 0.5;
      const tx0 = roadSlope(sBack), tz0 = roadTangentZ(sBack), inv0 = 1 / Math.hypot(tx0, tz0), nx0 = -tz0 * inv0, nz0 = tx0 * inv0;
      const tx1 = roadSlope(sTip), tz1 = roadTangentZ(sTip), inv1 = 1 / Math.hypot(tx1, tz1), nx1 = -tz1 * inv1, nz1 = tx1 * inv1;
      const bx = roadX(sBack) + nx0 * latOffset, bz = roadZ(sBack) + nz0 * latOffset;
      const txP = roadX(sTip) + nx1 * (latOffset + skew), tzP = roadZ(sTip) + nz1 * (latOffset + skew);
      // Left wing + Right wing forming a crisp forward chevron '>'
      pushQuad(aPos, ac++, bx - nx0 * wingHalf, bz - nz0 * wingHalf, nx0, nz0, 0.22, txP, tzP, nx1, nz1, 0.14, 0.036);
      pushQuad(aPos, ac++, bx + nx0 * wingHalf, bz + nz0 * wingHalf, nx0, nz0, 0.22, txP, tzP, nx1, nz1, 0.14, 0.036);
    }

    const branches = map?.branches || [];
    for (const b of branches) {
      const start = b.center - b.len * 0.5;
      const end = b.center + b.len * 0.5;
      const stepS = 4;
      for (let ss = start; ss < end; ss += stepS) {
        const sA = ss;
        const sB = Math.min(end, ss + stepS);
        if (sB < base - 10 || sA > windowEnd + 10) continue;
        const tA = (sA - start) / Math.max(1, end - start);
        const tB = (sB - start) / Math.max(1, end - start);
        const envA = Math.sin(clamp(tA, 0, 1) * Math.PI);
        const envB = Math.sin(clamp(tB, 0, 1) * Math.PI);
        const offA = b.side * (ROAD.driveHalf + envA * 2.4);
        const offB = b.side * (ROAD.driveHalf + envB * 2.4);

        const txA = roadSlope(sA), tzA = roadTangentZ(sA), invA = 1 / Math.hypot(txA, tzA), nxA = -tzA * invA, nzA = txA * invA;
        const txB = roadSlope(sB), tzB = roadTangentZ(sB), invB = 1 / Math.hypot(txB, tzB), nxB = -tzB * invB, nzB = txB * invB;
        const cxA = roadX(sA) + nxA * offA, czA = roadZ(sA) + nzA * offA;
        const cxB = roadX(sB) + nxB * offB, czB = roadZ(sB) + nzB * offB;

        // Continuous separate gravel shortcut roadbed (5.4m wide)
        if (gc < DASH_SLOTS) {
          pushQuad(gPos, gc++, cxA, czA, nxA, nzA, 2.7, cxB, czB, nxB, nzB, 2.7, 0.012);
        }
        // Cyan/gold edge dashes along the gravel shortcut + orange main-lane hint
        if (Math.floor((ss - start) / stepS) % 2 === 0) {
          if (lc < DASH_SLOTS) {
            pushQuad(lPos, lc++, cxA + nxA * b.side * 2.45, czA + nzA * b.side * 2.45, nxA, nzA, 0.2,
              cxB + nxB * b.side * 2.45, czB + nzB * b.side * 2.45, nxB, nzB, 0.2, 0.025);
          }
          const mainHintOff = b.side * (ROAD.halfWidth - 2.6);
          if (rc < DASH_SLOTS) {
            pushQuad(rPos, rc++, roadX(sA) + nxA * mainHintOff, roadZ(sA) + nzA * mainHintOff, nxA, nzA, 0.18,
              roadX(sB) + nxB * mainHintOff, roadZ(sB) + nzB * mainHintOff, nxB, nzB, 0.18, 0.025);
          }
        }
        if (Math.floor((ss - start) / stepS) % 3 === 1 && tA > 0.14 && tA < 0.86) {
          pushChevron(sA + 2, offA, 0.78, 2.5, 0);
        }
      }

      // Split island curbs & painted gore between main asphalt edge and gravel path
      const islStart = start + b.len * 0.14;
      const islEnd = end - b.len * 0.14;
      for (let is = islStart; is < islEnd; is += 5.5) {
        if (is + 5.5 < base - 10 || is > windowEnd + 10) continue;
        const tMid = (is + 2.75 - start) / Math.max(1, end - start);
        const env = Math.sin(clamp(tMid, 0, 1) * Math.PI);
        const islOff = b.side * (ROAD.halfWidth - 0.1);
        const halfW = 0.55 * env + 0.18;
        const sA = is;
        const sB = Math.min(islEnd, is + 4.4);
        const txA = roadSlope(sA), tzA = roadTangentZ(sA), invA = 1 / Math.hypot(txA, tzA), nxA = -tzA * invA, nzA = txA * invA;
        const txB = roadSlope(sB), tzB = roadTangentZ(sB), invB = 1 / Math.hypot(txB, tzB), nxB = -tzB * invB, nzB = txB * invB;
        if (ic < DASH_SLOTS) {
          pushQuad(iPos, ic++, roadX(sA) + nxA * islOff, roadZ(sA) + nzA * islOff, nxA, nzA, halfW,
            roadX(sB) + nxB * islOff, roadZ(sB) + nzB * islOff, nxB, nzB, halfW, 0.024);
        }
        if (curbCount < curbSlotMax && env > 0.35) {
          const sM = (sA + sB) * 0.5;
          const txM = roadSlope(sM), tzM = roadTangentZ(sM), invM = 1 / Math.hypot(txM, tzM);
          _dummy.position.set(roadX(sM) + (-tzM * invM) * islOff, 0.11, roadZ(sM) + (txM * invM) * islOff);
          _dummy.rotation.set(0, roadYaw(sM), 0);
          _dummy.scale.set(0.75 + env * 0.45, 1, 1);
          _dummy.updateMatrix();
          curbs.setMatrixAt(curbCount++, _dummy.matrix);
        }
      }

      // Explicit entrance & exit gore bollards + directional chevron arrows pointing onto gravel
      const entryS = start + b.len * 0.08;
      const exitS = end - b.len * 0.08;
      for (const [markS, isEntry] of [[entryS, true], [exitS, false]]) {
        if (markS < base - 20 || markS > windowEnd + 20) continue;
        const txM = roadSlope(markS), tzM = roadTangentZ(markS), invM = 1 / Math.hypot(txM, tzM);
        const islOff = b.side * (ROAD.halfWidth - 0.1);
        if (bollardCount < bollardMax) {
          _dummy.position.set(roadX(markS) + (-tzM * invM) * islOff, 0, roadZ(markS) + (txM * invM) * islOff);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          bollards.setMatrixAt(bollardCount++, _dummy.matrix);
        }
        const skew = isEntry ? b.side * 1.4 : -b.side * 1.4;
        pushChevron(markS - 3.5, b.side * (isEntry ? 4.2 : 6.4), 0.95, 2.8, skew);
        pushChevron(markS, b.side * (isEntry ? 5.6 : 4.8), 0.95, 2.8, skew);
      }
    }
    let sidewalkCount = 0;
    let walkS = Math.ceil((base + SIDEWALK_STEP * 0.5) / SIDEWALK_STEP) * SIDEWALK_STEP;
    while (sidewalkCount + 2 <= SIDEWALK_POOL && walkS < windowEnd) {
      if (!branchInfoAt(walkS)) {
        const txW = roadSlope(walkS);
        const tzW = roadTangentZ(walkS);
        const invW = 1 / Math.hypot(txW, tzW);
        const nxW = -tzW * invW;
        const nzW = txW * invW;
        for (const side of [-1, 1]) {
          const off = side * (ROAD.halfWidth + 0.32);
          _dummy.position.set(roadX(walkS) + nxW * off, 0, roadZ(walkS) + nzW * off);
          _dummy.rotation.set(0, roadYaw(walkS), 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          sidewalk.setMatrixAt(sidewalkCount++, _dummy.matrix);
        }
      }
      walkS += SIDEWALK_STEP;
    }
    sidewalk.count = sidewalkCount;
    sidewalk.instanceMatrix.needsUpdate = true;

    curbs.count = curbCount;
    bollards.count = bollardCount;
    curbs.instanceMatrix.needsUpdate = true;
    bollards.instanceMatrix.needsUpdate = true;

    choiceGeoL.setDrawRange(0, lc * 6);
    choiceGeoR.setDrawRange(0, rc * 6);
    gravelGeo.setDrawRange(0, gc * 6);
    islandGeo.setDrawRange(0, ic * 6);
    arrowGeo.setDrawRange(0, ac * 6);
    choiceGeoL.attributes.position.needsUpdate = true;
    choiceGeoR.attributes.position.needsUpdate = true;
    gravelGeo.attributes.position.needsUpdate = true;
    islandGeo.attributes.position.needsUpdate = true;
    arrowGeo.attributes.position.needsUpdate = true;
  }

  function setMode(mode) {
    const dusk = mode === 'dusk';
    asphalt.material.color.setHex(dusk ? ROAD_COLORS.duskAsphalt : ROAD_COLORS.asphalt);
    asphalt.material.roughness = dusk ? 0.22 : 0.34;
    asphalt.material.metalness = dusk ? 0.28 : 0.16;
    asphalt.material.clearcoat = dusk ? 0.95 : 0.88;
    asphalt.material.envMapIntensity = dusk ? 2.15 : 1.65;
    gravelMat.color.setHex(dusk ? 0x6b5f52 : 0xc9ae7e);
    edgeMaterial.color.setHex(dusk ? ROAD_COLORS.duskEdge : ROAD_COLORS.edge);
    centerLineMat.color.setHex(dusk ? ROAD_COLORS.duskCenterLine : ROAD_COLORS.centerLine);
    centerRight.material.color.setHex(dusk ? ROAD_COLORS.duskCenterLine : ROAD_COLORS.centerLine);
    shoulderLeft.material.color.setHex(dusk ? ROAD_COLORS.duskShoulder : ROAD_COLORS.shoulder);
    shoulderRight.material.color.setHex(dusk ? ROAD_COLORS.duskShoulder : ROAD_COLORS.shoulder);
    curbMaterial.color.setHex(dusk ? ROAD_COLORS.duskCurb : ROAD_COLORS.curb);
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
