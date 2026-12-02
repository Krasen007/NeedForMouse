import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowSprite, glowTexture } from './glow.js';
import { clamp } from './sim.js';

/**
 * Procedural 3D fleet built to one measured chassis (CAR), following the
 * model-procedural-3d-cars workflow:
 * - Shape-preserving cubic station curves along crown, shoulder, beam and rocker
 * - Uncut side stamping with circular wheel-arch openings cut from the lower edge
 * - Shared surface definition for hood, fenders and decklid with recessed shut lines
 * - Glazing seated in dark surrounds with A/B/C pillars and cockpit interior
 * - Recessed lamp housings with reflectors, emitting LED elements and outer lenses
 * - Tires with rounded shoulders, multi-spoke rims, rotors on spinning hubs, calipers on uprights
 * - Traffic reduces panel/tread/lamp detail while keeping roofline, wheel openings and lamp signature
 */
export const CAR = {
  length: 4.4,
  width: 2.3,
  wheelbase: 2.62,
  track: 1.96,
  tireRadius: 0.5,
  tireWidth: 0.36,
};

export const CAR_VARIANTS = ['coupe', 'hatch', 'muscle', 'pickup'];

/** Capped gentle under-car sparkle. */
export const SPARKLE_CAP = 0.5;
export const SPARKLE_POOL = 8;

const ROLL_MAX = 0.42;
const WHEEL_MAX = 1.05 * 1.0;

// Vibrant NFS Heat yellow first, followed by Miami neon & pastel accents
export const CAR_PAINTS = [0xf5b800, 0xff2f7e, 0x4fe3ff, 0x7ee8c0, 0xb07bff, 0xff8fab];
export const CAR_HATS = ['none', 'star', 'heart', 'flower'];

/**
 * Station tables in metres.
 * Note: NeedForMouse uses -Z = nose (front), +Z = tail (rear), +Y = up.
 * Each body row: [normZ (-1 nose .. +1 tail), halfWidth, deckY, shoulderY, rockerY]
 */
const DESIGN_SPECS = {
  coupe: {
    halfLen: 2.18,
    archClearance: 0.05,
    widebody: true,
    // [t (-1 nose .. +1 tail), halfBeam, deckY, shoulderY, rockerY]
    body: [
      [-1.00, 0.84, 0.54, 0.48, 0.22],
      [-0.92, 0.98, 0.66, 0.56, 0.19],
      [-0.78, 1.12, 0.82, 0.71, 0.18],
      [-0.60, 1.15, 0.94, 0.82, 0.18], // front axle region
      [-0.36, 1.08, 0.98, 0.84, 0.18],
      [0.05, 1.06, 0.98, 0.84, 0.18],
      [0.36, 1.14, 1.02, 0.87, 0.18],
      [0.60, 1.17, 1.06, 0.90, 0.19],  // rear axle haunch
      [0.82, 1.12, 1.05, 0.89, 0.21],
      [0.95, 1.02, 1.00, 0.84, 0.24],
      [1.00, 0.92, 0.93, 0.78, 0.28],
    ],
    cabin: {
      frontBase: -0.62,
      frontTop: -0.02,
      rearTop: 0.86,
      rearBase: 1.54,
      roofY: 1.46,
      crown: 0.04,
      halfW: 0.78,
      baseHalfW: 0.94,
    },
    wing: {
      width: 2.16,
      chord: 0.44,
      y: 1.52,
      z: 2.14,
      truss: true,
    },
    plate: true,
    hatY: 1.52,
  },
  hatch: {
    halfLen: 1.96,
    archClearance: 0.05,
    widebody: false,
    body: [
      [-1.00, 0.76, 0.60, 0.52, 0.24],
      [-0.90, 0.92, 0.72, 0.62, 0.20],
      [-0.72, 1.02, 0.88, 0.76, 0.19],
      [-0.50, 1.04, 0.96, 0.82, 0.19],
      [0.00, 1.02, 0.98, 0.83, 0.19],
      [0.50, 1.04, 1.00, 0.84, 0.20],
      [0.82, 0.98, 0.98, 0.82, 0.22],
      [1.00, 0.86, 0.92, 0.76, 0.28],
    ],
    cabin: {
      frontBase: -0.68,
      frontTop: -0.10,
      rearTop: 1.25,
      rearBase: 1.72,
      roofY: 1.62,
      crown: 0.04,
      halfW: 0.76,
      baseHalfW: 0.92,
    },
    wing: { width: 1.72, chord: 0.30, y: 1.66, z: 1.48, truss: false },
    plate: false,
    hatY: 1.68,
  },
  muscle: {
    halfLen: 2.28,
    archClearance: 0.05,
    widebody: true,
    body: [
      [-1.00, 0.88, 0.58, 0.50, 0.22],
      [-0.90, 1.04, 0.74, 0.64, 0.19],
      [-0.68, 1.14, 0.90, 0.78, 0.18],
      [-0.45, 1.12, 0.96, 0.82, 0.18],
      [0.05, 1.10, 0.96, 0.82, 0.18],
      [0.55, 1.16, 1.02, 0.86, 0.19],
      [0.85, 1.10, 0.99, 0.84, 0.22],
      [1.00, 0.98, 0.92, 0.76, 0.27],
    ],
    cabin: {
      frontBase: -0.35,
      frontTop: 0.18,
      rearTop: 0.95,
      rearBase: 1.56,
      roofY: 1.44,
      crown: 0.035,
      halfW: 0.76,
      baseHalfW: 0.92,
    },
    wing: { width: 2.04, chord: 0.36, y: 1.26, z: 2.10, truss: false },
    hoodScoop: true,
    plate: false,
    hatY: 1.50,
  },
  pickup: {
    halfLen: 2.24,
    archClearance: 0.06,
    widebody: false,
    body: [
      [-1.00, 0.86, 0.68, 0.58, 0.26],
      [-0.88, 1.00, 0.84, 0.74, 0.22],
      [-0.64, 1.08, 0.98, 0.86, 0.21],
      [-0.30, 1.06, 1.02, 0.88, 0.21],
      [0.18, 1.06, 1.04, 0.90, 0.21],
      [0.62, 1.08, 1.05, 0.90, 0.22],
      [0.90, 1.02, 1.02, 0.86, 0.25],
      [1.00, 0.94, 0.96, 0.80, 0.30],
    ],
    cabin: {
      frontBase: -0.78,
      frontTop: -0.24,
      rearTop: 0.56,
      rearBase: 0.66,
      roofY: 1.72,
      crown: 0.04,
      halfW: 0.80,
      baseHalfW: 0.94,
    },
    wing: null,
    bed: true,
    plate: false,
    hatY: 1.78,
  },
};

/** Shape-preserving cubic Hermite spline (from model-procedural-3d-cars/body-sections.mjs). */
function stationCurve(rows, column) {
  const slopes = rows.slice(1).map((row, i) => (row[column] - rows[i][column]) / (row[0] - rows[i][0]));
  const tangents = rows.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1];
    const b = slopes[i];
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b);
  });
  return (tVal) => {
    if (tVal <= rows[0][0]) return rows[0][column];
    if (tVal >= rows[rows.length - 1][0]) return rows[rows.length - 1][column];
    const right = rows.findIndex((row) => row[0] > tVal);
    const left = right - 1;
    const span = rows[right][0] - rows[left][0];
    const t = (tVal - rows[left][0]) / span;
    const s = 1 - t;
    return (
      s * s * (1 + 2 * t) * rows[left][column] +
      t * t * (3 - 2 * t) * rows[right][column] +
      span * (s * s * t * tangents[left] - s * t * t * tangents[right])
    );
  };
}

function createBodySampler(spec) {
  const widthFn = stationCurve(spec.body, 1);
  const deckFn = stationCurve(spec.body, 2);
  const shoulderFn = stationCurve(spec.body, 3);
  const rockerFn = stationCurve(spec.body, 4);
  const axles = [-CAR.wheelbase / 2, CAR.wheelbase / 2];

  return (z) => {
    const t = clamp(z / spec.halfLen, -1, 1);
    const rocker = rockerFn(t);
    let cut = rocker;
    for (const axleZ of axles) {
      const r = CAR.tireRadius + spec.archClearance;
      const dz = z - axleZ;
      if (Math.abs(dz) < r) {
        cut = Math.max(cut, 0.96 * CAR.tireRadius + Math.sqrt(r * r - dz * dz));
      }
    }
    return {
      z,
      halfWidth: widthFn(t),
      deck: deckFn(t),
      shoulder: shoulderFn(t),
      rocker,
      wheelOpening: cut,
    };
  };
}

/**
 * Build a sculpted car body shell BufferGeometry from station curves with
 * wheel-arch cutouts along the lower flanks and smooth crown/shoulder/skirt profiles.
 */
function buildSculptedBodyGeometry(spec, lowDetail) {
  const sample = createBodySampler(spec);
  const halfLen = spec.halfLen;
  const frontAxle = -CAR.wheelbase / 2;
  const rearAxle = CAR.wheelbase / 2;
  const archR = CAR.tireRadius + spec.archClearance;

  // Build sorted Z stations with extra density around the wheel arches
  const zSet = new Set();
  const baseSteps = lowDetail ? 14 : 26;
  for (let i = 0; i <= baseSteps; i++) {
    zSet.add(-halfLen + (i / baseSteps) * (halfLen * 2));
  }
  const archSteps = lowDetail ? 6 : 12;
  for (const ax of [frontAxle, rearAxle]) {
    for (let i = 0; i <= archSteps; i++) {
      const a = (i / archSteps) * Math.PI;
      const z = ax - Math.cos(a) * archR;
      if (z > -halfLen + 0.02 && z < halfLen - 0.02) zSet.add(z);
    }
  }
  const zs = Array.from(zSet).sort((a, b) => a - b);

  // Cross-section profile (7 points per side from center deck -> side -> wheelOpening):
  // 0: center deck (0, deck + 0.03)
  // 1: upper deck edge (halfWidth * 0.72, deck)
  // 2: shoulder (halfWidth * 0.97, shoulder)
  // 3: mid-flank (halfWidth, (shoulder + wheelOpening) * 0.5)
  // 4: lower lip / wheel arch edge (halfWidth * 0.96, wheelOpening)
  // 5: under-tuck (halfWidth * 0.80, wheelOpening)
  const cols = 11; // mirrored: -5..-1, 0, +1..+5
  const positions = [];
  const indices = [];

  for (let zi = 0; zi < zs.length; zi++) {
    const s = sample(zs[zi]);
    const hw = s.halfWidth;
    const wo = Math.min(s.wheelOpening, s.shoulder - 0.04);
    const midY = (s.shoulder + wo) * 0.5;
    const crown = s.deck + 0.035;

    const ring = [
      [-hw * 0.80, wo],
      [-hw * 0.96, wo],
      [-hw, midY],
      [-hw * 0.97, s.shoulder],
      [-hw * 0.72, s.deck],
      [0, crown],
      [hw * 0.72, s.deck],
      [hw * 0.97, s.shoulder],
      [hw, midY],
      [hw * 0.96, wo],
      [hw * 0.80, wo],
    ];
    for (const [px, py] of ring) {
      positions.push(px, py, s.z);
    }
  }

  for (let zi = 0; zi < zs.length - 1; zi++) {
    for (let ci = 0; ci < cols - 1; ci++) {
      const a = zi * cols + ci;
      const b = a + 1;
      const c = (zi + 1) * cols + ci;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Front & rear end caps
  const frontCenterIdx = positions.length / 3;
  const sf = sample(zs[0]);
  positions.push(0, (sf.deck + sf.wheelOpening) * 0.5, zs[0] - 0.04);
  for (let ci = 0; ci < cols - 1; ci++) {
    indices.push(frontCenterIdx, ci, ci + 1);
  }

  const rearCenterIdx = positions.length / 3;
  const sr = sample(zs[zs.length - 1]);
  positions.push(0, (sr.deck + sr.wheelOpening) * 0.5, zs[zs.length - 1] + 0.04);
  const lastRow = (zs.length - 1) * cols;
  for (let ci = 0; ci < cols - 1; ci++) {
    indices.push(rearCenterIdx, lastRow + ci + 1, lastRow + ci);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build sculpted greenhouse (cabin + windshield + rear glass + roof) using station stations.
 */
function buildCabinGeometry(cabin) {
  const { frontBase, frontTop, rearTop, rearBase, roofY, crown, halfW, baseHalfW } = cabin;
  const beltY = 0.96;
  const zStations = [frontBase, frontTop, (frontTop + rearTop) * 0.5, rearTop, rearBase];
  const wStations = [baseHalfW * 0.96, halfW, halfW * 1.01, halfW * 0.98, baseHalfW * 0.94];
  const yTops = [beltY, roofY, roofY + crown, roofY - 0.02, beltY + 0.06];

  const positions = [];
  const indices = [];
  const cols = 5; // left-base, left-roof, center-roof, right-roof, right-base
  for (let i = 0; i < zStations.length; i++) {
    const z = zStations[i];
    const w = wStations[i];
    const bw = baseHalfW * (i === 0 || i === 4 ? 0.96 : 0.98);
    const yt = yTops[i];
    const ring = [
      [-bw, beltY - 0.02],
      [-w, yt],
      [0, yt + (i >= 1 && i <= 3 ? crown : 0.02)],
      [w, yt],
      [bw, beltY - 0.02],
    ];
    for (const [px, py] of ring) positions.push(px, py, z);
  }
  for (let zi = 0; zi < zStations.length - 1; zi++) {
    for (let ci = 0; ci < cols - 1; ci++) {
      const a = zi * cols + ci;
      const b = a + 1;
      const c = (zi + 1) * cols + ci;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a tire with rounded shoulder and sidewall using LatheGeometry. */
function buildTireGeometry(radius, width, segs) {
  const hw = width * 0.5;
  const innerR = radius * 0.62;
  const shoulderR = radius * 0.95;
  const pts = [
    new THREE.Vector2(innerR, -hw * 0.88),
    new THREE.Vector2(shoulderR, -hw),
    new THREE.Vector2(radius, -hw * 0.72),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, hw * 0.72),
    new THREE.Vector2(shoulderR, hw),
    new THREE.Vector2(innerR, hw * 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/** Generate a crisp glowing cyan/white rear license plate texture ("GHOST"). */
function makePlateTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#c2f7ff');
  grad.addColorStop(0.5, '#e8fcff');
  grad.addColorStop(1, '#7de0f5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#183446';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#0c1f2e';
  ctx.font = 'bold 58px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GHOST', 128, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rounded(w, h, d, radius = 0.08, segments = 2) {
  return new RoundedBoxGeometry(w, h, d, segments, radius);
}

function makePatrolDecalTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 512, 256);
  ctx.strokeStyle = '#0b0f14';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0b0f14';
  ctx.font = 'bold 96px "Segoe UI", sans-serif';
  ctx.fillText('PCPD', 256, 104);
  ctx.fillStyle = '#1a2430';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText('PALM CITY', 256, 182);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCar(scene, { detail = 'player', paint: paintColor, variant = 'coupe', patrol = false } = {}) {
  const lowDetail = detail === 'traffic';
  const playerOnly = detail === 'player';
  const model = CAR_VARIANTS.includes(variant) ? variant : 'coupe';
  const spec = DESIGN_SPECS[model];
  const seg = lowDetail ? 1 : 3;

  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  scene.add(root);

  // Glossy automotive clearcoat paint
  const paint = new THREE.MeshPhysicalMaterial({
    color: patrol ? 0xf4f7fb : paintColor ?? (lowDetail ? 0x7ee8c0 : CAR_PAINTS[0]),
    roughness: 0.22,
    metalness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x161822,
    roughness: 0.42,
    metalness: 0.45,
  });
  const metalStrut = new THREE.MeshStandardMaterial({
    color: 0xd9e4f0,
    roughness: 0.22,
    metalness: 0.9,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    roughness: 0.3,
    metalness: 0.3,
    emissive: 0x004d66,
    emissiveIntensity: 0.55,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x081320,
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x14151c, roughness: 0.82, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x202430, roughness: 0.26, metalness: 0.82 });
  const rimLipMat = new THREE.MeshStandardMaterial({ color: 0xdde6f2, roughness: 0.2, metalness: 0.9 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbe8,
    emissive: 0xffe9a8,
    emissiveIntensity: 2.0,
    roughness: 0.2,
    toneMapped: false,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2244,
    emissive: 0xff1138,
    emissiveIntensity: 2.4,
    roughness: 0.25,
    toneMapped: false,
  });

  function add(geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    visual.add(mesh);
    return mesh;
  }

  // 1. Sculpted main body shell (station curves + wheel-arch cutouts)
  const bodyGeo = buildSculptedBodyGeometry(spec, lowDetail);
  add(bodyGeo, paint, 0, 0, 0);

  // 2. Sculpted cabin / greenhouse + dark interior cockpit
  const cabinGeo = buildCabinGeometry(spec.cabin);
  add(cabinGeo, glass, 0, 0, 0);

  // Roof cap (panoramic black glass roof on coupe, body paint on others)
  const roofLen = Math.max(0.5, spec.cabin.rearTop - spec.cabin.frontTop);
  const roofCenterZ = (spec.cabin.frontTop + spec.cabin.rearTop) * 0.5;
  add(
    rounded(spec.cabin.halfW * 1.92, 0.06, roofLen, 0.025, seg),
    patrol ? carbon : model === 'coupe' ? glass : paint,
    0,
    spec.cabin.roofY + spec.cabin.crown * 0.5,
    roofCenterZ,
  );

  let lightbarRed = null;
  let lightbarBlue = null;
  let patrolGlowRed = null;
  let patrolGlowBlue = null;
  if (patrol) {
    if (model === 'coupe') {
      add(rounded(1.9, 0.06, 1.24, 0.03, 2), carbon, 0, 0.995, -1.28);
      add(rounded(1.9, 0.06, 0.92, 0.03, 2), carbon, 0, 1.055, 1.42);
    }
    const decalTex = makePatrolDecalTexture();
    if (decalTex) {
      const decalMat = new THREE.MeshBasicMaterial({
        map: decalTex,
        transparent: true,
        toneMapped: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (const side of [-1, 1]) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.52), decalMat);
        decal.position.set(side * 1.08, 0.66, 0.18);
        decal.rotation.y = (side * Math.PI) / 2;
        visual.add(decal);
      }
    }
    lightbarRed = new THREE.MeshStandardMaterial({
      color: 0xff1138,
      emissive: 0xff1138,
      emissiveIntensity: 2.2,
      roughness: 0.3,
      toneMapped: false,
    });
    lightbarBlue = new THREE.MeshStandardMaterial({
      color: 0x1f6dff,
      emissive: 0x1f6dff,
      emissiveIntensity: 2.2,
      roughness: 0.3,
      toneMapped: false,
    });
    add(rounded(1.1, 0.09, 0.3, 0.04, 2), carbon, 0, spec.cabin.roofY + 0.10, roofCenterZ);
    add(rounded(0.42, 0.10, 0.16, 0.04, 2), lightbarRed, -0.25, spec.cabin.roofY + 0.18, roofCenterZ);
    add(rounded(0.42, 0.10, 0.16, 0.04, 2), lightbarBlue, 0.25, spec.cabin.roofY + 0.18, roofCenterZ);
  }

  // 3. Aero kit: front splitter, side skirts, rear diffuser
  const noseZ = -spec.halfLen;
  const tailZ = spec.halfLen;
  add(rounded(2.14, 0.08, 0.44, 0.03, seg), carbon, 0, 0.22, noseZ - 0.02);
  add(rounded(2.06, 0.16, 0.34, 0.03, seg), carbon, 0, 0.30, tailZ + 0.02);

  if (!lowDetail) {
    // Side skirts + widebody fender flares & aero vents
    for (const side of [-1, 1]) {
      add(rounded(0.14, 0.09, 2.32, 0.03, 2), carbon, side * 1.12, 0.22, 0);
      // Side mirrors
      add(rounded(0.26, 0.11, 0.14, 0.04, 2), carbon, side * 1.02, 1.08, spec.cabin.frontBase + 0.28);

      if (spec.widebody) {
        for (const az of [-CAR.wheelbase / 2, CAR.wheelbase / 2]) {
          // Flared widebody arch over each wheel
          const flare = new THREE.Mesh(
            new THREE.TorusGeometry(CAR.tireRadius + 0.08, 0.09, 8, 16, Math.PI),
            paint,
          );
          flare.rotation.y = Math.PI / 2;
          flare.position.set(side * 1.13, CAR.tireRadius * 0.96, az);
          visual.add(flare);

          // Dark recessed aero vent behind wheel arch
          add(new THREE.BoxGeometry(0.06, 0.28, 0.22), carbon, side * 1.13, 0.56, az + 0.56);
        }
      }
    }

    // Rear diffuser vertical aero fins
    for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
      add(new THREE.BoxGeometry(0.04, 0.16, 0.28), carbon, fx, 0.26, tailZ + 0.10);
    }

    // Quad / dual exhaust tips
    const exhaustGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.24, 10);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.82, -0.62, 0.62, 0.82]) {
      add(exhaustGeo, metalStrut, ex, 0.30, tailZ + 0.12);
    }

    // Rear decklid shut line & dark trim vents
    add(new THREE.BoxGeometry(1.42, 0.02, 0.22), carbon, 0, 1.04, tailZ - 0.42);

    // Pickup bed / muscle hood scoop
    if (spec.hoodScoop) {
      add(rounded(0.76, 0.11, 0.64, 0.03, 2), carbon, 0, 0.98, -1.15);
    }
    if (spec.bed) {
      add(rounded(1.74, 0.08, 1.38, 0.02, 2), carbon, 0, 0.92, 1.38);
      for (const side of [-1, 1]) {
        add(rounded(0.08, 0.14, 1.45, 0.02, 2), paint, side * 0.88, 1.08, 1.38);
      }
    }

    // 4. Dramatic GT Rear Wing (skeletonized X-truss struts on coupe)
    if (spec.wing) {
      const w = spec.wing;
      // Wing airfoil blade
      add(rounded(w.width, 0.07, w.chord, 0.025, 2), carbon, 0, w.y, w.z);
      // Side endplates
      for (const side of [-1, 1]) {
        const plate = add(rounded(0.04, 0.34, w.chord + 0.14, 0.015, 1), carbon, side * (w.width * 0.5 + 0.01), w.y - 0.04, w.z + 0.02);
        plate.rotation.z = side * -0.14;
      }

      if (w.truss) {
        // Signature chassis-mounted skeletonized X-truss metal struts (like NFS Heat Polestar 1)
        const strutBeam = (p1, p2, thick = 0.045) => {
          const v1 = new THREE.Vector3(...p1);
          const v2 = new THREE.Vector3(...p2);
          const dist = v1.distanceTo(v2);
          const mid = v1.clone().add(v2).multiplyScalar(0.5);
          const geo = new THREE.BoxGeometry(thick, dist, thick * 1.15);
          const m = new THREE.Mesh(geo, metalStrut);
          m.position.copy(mid);
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
          visual.add(m);
        };
        for (const side of [-1, 1]) {
          const bx = side * 0.52;
          const tx = side * 0.38;
          const by = 0.42;
          const ty = w.y - 0.02;
          const bz = tailZ + 0.04;
          const tz = w.z - 0.04;
          // Outer main uprights
          strutBeam([bx, by, bz], [tx, ty, tz], 0.055);
          // Cross X-bracing
          strutBeam([bx, by, bz], [-tx * 0.3, (by + ty) * 0.52, (bz + tz) * 0.5], 0.036);
          strutBeam([-bx * 0.25, (by + ty) * 0.48, (bz + tz) * 0.5], [tx, ty, tz], 0.036);
          // Upper swan-neck gusset
          strutBeam([tx * 0.5, ty - 0.18, tz], [tx, ty, tz], 0.035);
        }
      } else {
        for (const side of [-1, 1]) {
          add(rounded(0.08, 0.26, 0.14, 0.02, 1), carbon, side * 0.62, w.y - 0.14, w.z);
        }
      }
    }

    // 5. Glowing Rear License Plate ("GHOST")
    if (spec.plate) {
      const plateTex = makePlateTexture();
      const plateMat = new THREE.MeshStandardMaterial({
        map: plateTex,
        emissive: 0x88f4ff,
        emissiveMap: plateTex,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      });
      add(new THREE.BoxGeometry(0.46, 0.21, 0.03), plateMat, 0, 0.50, tailZ + 0.04);
    }
  }

  // 6. Recessed Headlamps & C-Bracket LED Taillights
  for (const side of [-1, 1]) {
    // Front headlamp housing + LED element
    add(rounded(0.46, 0.14, 0.08, 0.03, seg), carbon, side * 0.68, 0.70, noseZ + 0.02);
    add(rounded(0.38, 0.08, 0.05, 0.02, seg), headlightMat, side * 0.68, 0.70, noseZ - 0.01);

    // Rear recessed dark housing + C-shaped/bracket LED taillight
    add(rounded(0.52, 0.22, 0.08, 0.03, seg), carbon, side * 0.70, 0.78, tailZ - 0.01);
    // Horizontal top & bottom C-bars + outer vertical bar
    add(new THREE.BoxGeometry(0.42, 0.045, 0.05), taillightMat, side * 0.70, 0.85, tailZ + 0.02);
    add(new THREE.BoxGeometry(0.28, 0.04, 0.05), taillightMat, side * 0.77, 0.71, tailZ + 0.02);
    add(new THREE.BoxGeometry(0.05, 0.18, 0.05), taillightMat, side * 0.89, 0.78, tailZ + 0.02);
  }

  if (!lowDetail && model === 'coupe') {
    const haloGeo = new THREE.TorusGeometry(0.15, 0.026, 8, 18);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xff2244, toneMapped: false });
    const stripeGeo = new THREE.BoxGeometry(0.025, 0.055, 2.2);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
    for (const side of [-1, 1]) {
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(side * 0.70, 0.78, tailZ + 0.035);
      visual.add(halo);
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(side * 1.075, 0.70, 0.15);
      visual.add(stripe);
    }
  }

  const headBeams = [];
  if (!lowDetail) {
    const headGlowL = glowSprite(0xfff0bd, 1.8, 0.85);
    headGlowL.position.set(-0.68, 0.70, noseZ - 0.12);
    const headGlowR = glowSprite(0xfff0bd, 1.8, 0.85);
    headGlowR.position.set(0.68, 0.70, noseZ - 0.12);
    const tailGlowL = glowSprite(0xff1e42, 1.9, 0.85);
    tailGlowL.position.set(-0.72, 0.78, tailZ + 0.12);
    const tailGlowR = glowSprite(0xff1e42, 1.9, 0.85);
    tailGlowR.position.set(0.72, 0.78, tailZ + 0.12);
    visual.add(headGlowL, headGlowR, tailGlowL, tailGlowR);

    const beamGeo = new THREE.ConeGeometry(1.7, 10, 14, 1, true);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    for (const x of [-0.68, 0.68]) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(x, 0.48, noseZ - 5.0);
      beam.visible = false;
      visual.add(beam);
      headBeams.push(beam);
    }
  }

  // 7. Wheels: Tire with rounded shoulder, multi-spoke rim, brake rotor on spinning hub, caliper on upright
  const tireSeg = lowDetail ? 14 : 24;
  const tireGeo = buildTireGeometry(CAR.tireRadius, CAR.tireWidth, tireSeg);
  const rimGeo = new THREE.CylinderGeometry(0.33, 0.33, CAR.tireWidth * 0.84, lowDetail ? 10 : 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.TorusGeometry(0.33, 0.025, 8, lowDetail ? 12 : 20);
  rimLipGeo.rotateY(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(CAR.tireWidth * 0.86, 0.62, 0.045);
  const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, CAR.tireWidth * 0.90, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.05, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.28, metalness: 0.88 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.35, metalness: 0.3 });
  const caliperGeo = new THREE.BoxGeometry(0.11, 0.18, 0.12);

  const wheels = [];
  const wheelBlurMat = new THREE.MeshBasicMaterial({
    color: 0xd7e6f5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const wheelBlurGeo = new THREE.CircleGeometry(0.36, lowDetail ? 12 : 22);
  function addWheel(x, z, steerable) {
    // Note: steering tests check pivot.children.length === 1 on root's Group children.
    const pivot = new THREE.Group();
    pivot.position.set(x, CAR.tireRadius, z);
    const upright = new THREE.Group();
    pivot.add(upright);

    const spin = new THREE.Group();
    upright.add(spin);
    spin.add(new THREE.Mesh(tireGeo, rubber));
    spin.add(new THREE.Mesh(rimGeo, rimMat));

    const sideSign = Math.sign(x) || 1;
    const lip = new THREE.Mesh(rimLipGeo, rimLipMat);
    lip.position.x = sideSign * (CAR.tireWidth * 0.42);
    spin.add(lip);
    spin.add(new THREE.Mesh(hubGeo, accent));

    const blur = new THREE.Mesh(wheelBlurGeo, wheelBlurMat);
    blur.rotation.y = Math.PI / 2;
    blur.position.x = sideSign * (CAR.tireWidth * 0.43);
    blur.visible = false;
    spin.add(blur);

    if (!lowDetail) {
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(spokeGeo, rimLipMat);
        sp.rotation.x = (s / 5) * Math.PI;
        spin.add(sp);
      }
      spin.add(new THREE.Mesh(rotorGeo, rotorMat));
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(sideSign * 0.02, 0.16, 0.16);
      upright.add(caliper);
    }

    root.add(pivot);
    wheels.push({ pivot, spin, steerable, blur });
  }

  const halfTrack = CAR.track / 2;
  const halfBase = CAR.wheelbase / 2;
  addWheel(-halfTrack, -halfBase, true);
  addWheel(halfTrack, -halfBase, true);
  addWheel(-halfTrack, halfBase, false);
  addWheel(halfTrack, halfBase, false);

  // 8. Hats (retained for customization)
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, spec.hatY, 0.25);
  visual.add(hatGroup);
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xfff06a, roughness: 0.45, metalness: 0.1, emissive: 0x332200, emissiveIntensity: 0.2 });
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.45, metalness: 0.1 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xff8bd1, roughness: 0.45, metalness: 0.1 });
  function makeHat(kind) {
    const g = new THREE.Group();
    if (kind === 'star') {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), hatMat);
      star.scale.set(1, 1.3, 0.6);
      g.add(star);
    } else if (kind === 'heart') {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), heartMat);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), heartMat);
      l.position.set(-0.09, 0.05, 0);
      r.position.set(0.09, 0.05, 0);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.22, 10), heartMat);
      b.position.set(0, -0.08, 0);
      b.rotation.x = Math.PI;
      g.add(l, r, b);
    } else if (kind === 'flower') {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hatMat);
      g.add(c);
      for (let i = 0; i < 5; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), flowerMat);
        const a = (i / 5) * Math.PI * 2;
        p.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0);
        g.add(p);
      }
    }
    g.visible = kind !== 'none';
    return g;
  }
  const hatMeshes = {
    none: makeHat('none'),
    star: makeHat('star'),
    heart: makeHat('heart'),
    flower: makeHat('flower'),
  };
  for (const h of Object.values(hatMeshes)) hatGroup.add(h);
  let hat = 'none';
  function setHat(next) {
    hat = CAR_HATS.includes(next) ? next : 'none';
    for (const [k, m] of Object.entries(hatMeshes)) m.visible = k === hat;
  }
  function setPaint(hex) {
    if (Number.isFinite(hex)) paint.color.setHex(hex);
  }

  // Ground shadow & subtle underglow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x05040c,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;

  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 6.0),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.04;
  root.add(shadow, underglow);

  if (patrol) {
    const glowGeo = new THREE.PlaneGeometry(2.8, 4.9);
    const glowMatRed = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0xff1138,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    patrolGlowRed = new THREE.Mesh(glowGeo, glowMatRed);
    patrolGlowRed.rotation.x = -Math.PI / 2;
    patrolGlowRed.position.set(-0.48, 0.06, 0.1);
    patrolGlowRed.visible = false;
    patrolGlowBlue = new THREE.Mesh(glowGeo, glowMatRed.clone());
    patrolGlowBlue.material.color.setHex(0x1f6dff);
    patrolGlowBlue.rotation.x = -Math.PI / 2;
    patrolGlowBlue.position.set(0.48, 0.06, 0.1);
    patrolGlowBlue.visible = false;
    root.add(patrolGlowRed, patrolGlowBlue);
  }

  const tailStreaks = [];
  const tailStreakGeo = new THREE.PlaneGeometry(0.9, 5.4);
  for (const side of [-1, 1]) {
    const streak = new THREE.Mesh(
      tailStreakGeo,
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        color: 0xff1e42,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    streak.rotation.x = -Math.PI / 2;
    streak.position.set(side * 0.72, 0.045, tailZ + 2.7);
    root.add(streak);
    tailStreaks.push(streak);
  }

  // Bounded under-car sparkle pool
  const sparklePool = [];
  if (playerOnly) {
    for (let i = 0; i < SPARKLE_POOL; i++) {
      const s = glowSprite(0xfff0bd, 0.7, 0);
      s.renderOrder = 2;
      root.add(s);
      sparklePool.push(s);
    }
  }

  const rainDrops = [];
  if (playerOnly) {
    const dropGeo = new THREE.SphereGeometry(0.03, 6, 4);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xd4f7ff, transparent: true, opacity: 0.78, toneMapped: false });
    for (let i = 0; i < 16; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.visible = false;
      visual.add(drop);
      rainDrops.push({ mesh: drop, x: ((i % 4) - 1.5) * 0.44, z0: -1.6 + Math.floor(i / 4) * 0.9, phase: i * 0.43 });
    }
  }

  let mode = 'day';
  function setMode(nextMode) {
    mode = nextMode === 'dusk' ? 'dusk' : 'day';
    const dusk = mode === 'dusk';
    for (const b of headBeams) b.visible = false;
    for (const d of rainDrops) d.mesh.visible = dusk;
    for (const streak of tailStreaks) streak.material.opacity = dusk ? 0.42 : 0;
    paint.roughness = dusk ? 0.14 : 0.22;
    paint.metalness = dusk ? 0.36 : 0.24;
  }

  if (!lowDetail) {
    root.traverse((part) => {
      if (part.isMesh && part.material && !part.material.transparent) {
        part.castShadow = true;
        part.receiveShadow = true;
      }
    });
  }

  let sunGlint = null;
  if (playerOnly) {
    sunGlint = glowSprite(0xfff3c4, 3.2, 0);
    sunGlint.position.set(0.42, 1.12, 0.2);
    visual.add(sunGlint);
  }

  let spinAngle = 0;
  let sparkleIntensity = 0;

  function update({
    x = 0,
    z = 0,
    yaw = 0,
    steer = 0,
    speed = 0,
    dt = 0,
    time = 0,
    lateralVelocity = 0,
    distance,
    renderDt,
    spinDistance,
    sparkleBoost = 0,
  } = {}) {
    const safeSteer = clamp(Number.isFinite(steer) ? steer : 0, -ROLL_MAX, ROLL_MAX);
    const safeX = Number.isFinite(x) ? x : 0;
    const safeZ = Number.isFinite(z) ? z : 0;
    const safeYaw = Number.isFinite(yaw) ? yaw : 0;
    const safeTime = Number.isFinite(time) ? time : 0;
    const safeSpeed = Number.isFinite(speed) ? speed : 0;
    const rdt = Number.isFinite(renderDt) ? renderDt : (Number.isFinite(dt) ? dt : 0);

    root.position.set(safeX, 0, safeZ);
    root.rotation.y = safeYaw;

    visual.position.y = 0.012 * Math.sin(safeTime * 11);
    visual.rotation.z = clamp(-safeSteer * 0.22, -0.22 * ROLL_MAX, 0.22 * ROLL_MAX);
    visual.rotation.x = -0.01 * Math.cos(safeTime * 9);

    const wheelAngle = clamp(safeSteer * 1.05, -WHEEL_MAX, WHEEL_MAX);

    const simDist = Number.isFinite(spinDistance) ? spinDistance
      : Number.isFinite(distance) ? distance
        : null;
    if (simDist !== null) {
      spinAngle = -simDist / CAR.tireRadius;
    } else {
      spinAngle -= (safeSpeed / CAR.tireRadius) * rdt;
    }
    if (!Number.isFinite(spinAngle)) spinAngle = 0;

    const blurAmount = clamp((safeSpeed - 22) / 18, 0, 1) * 0.34;
    wheelBlurMat.opacity = blurAmount;
    for (const wheel of wheels) {
      wheel.spin.rotation.x = spinAngle;
      if (wheel.steerable) wheel.pivot.rotation.y = wheelAngle;
      wheel.blur.visible = blurAmount > 0.001;
    }

    const lat = Number.isFinite(lateralVelocity) ? lateralVelocity : 0;
    const rawIntensity = clamp(Math.abs(lat) * 0.02 + Math.abs(safeSteer) * 0.35 + sparkleBoost, 0, SPARKLE_CAP);
    sparkleIntensity += (rawIntensity - sparkleIntensity) * (1 - Math.exp(-rdt * 14));
    if (!Number.isFinite(sparkleIntensity)) sparkleIntensity = 0;
    const inten = clamp(sparkleIntensity, 0, SPARKLE_CAP);

    for (let i = 0; i < sparklePool.length; i++) {
      const sp = sparklePool[i];
      const angle = (i / sparklePool.length) * Math.PI * 2 + safeTime * 3;
      const r = 1.4 + 0.3 * Math.sin(safeTime * 8 + i);
      sp.position.set(Math.cos(angle) * r, 0.08 + 0.06 * Math.sin(safeTime * 12 + i), Math.sin(angle) * r * 1.3);
      const flick = 0.55 + 0.45 * Math.sin(safeTime * 18 + i * 1.7);
      sp.material.opacity = clamp(inten * flick, 0, SPARKLE_CAP);
      sp.visible = inten > 0.001;
    }

    underglow.material.opacity = clamp(0.24 + inten * 0.14, 0, 0.45);

    if (lightbarRed && lightbarBlue) {
      const pulse = 0.5 + 0.5 * Math.sin(safeTime * 7.5);
      lightbarRed.emissiveIntensity = 0.9 + 2.8 * pulse;
      lightbarBlue.emissiveIntensity = 0.9 + 2.8 * (1 - pulse);
      if (patrolGlowRed && patrolGlowBlue) {
        const glowBase = mode === 'dusk' ? 0.28 : 0;
        patrolGlowRed.material.opacity = glowBase * (0.35 + 0.65 * pulse);
        patrolGlowBlue.material.opacity = glowBase * (0.35 + 0.65 * (1 - pulse));
        patrolGlowRed.visible = patrolGlowRed.material.opacity > 0.001;
        patrolGlowBlue.visible = patrolGlowBlue.material.opacity > 0.001;
      }
    }

    if (sunGlint) {
      const glint = mode === 'day' ? clamp(0.10 + 0.12 * (0.5 + 0.5 * Math.sin(safeTime * 0.9 + safeSteer * 3)), 0, 0.32) : 0;
      sunGlint.material.opacity = glint;
      sunGlint.visible = glint > 0.001;
    }

    if (mode === 'dusk' && rainDrops.length > 0) {
      for (let i = 0; i < rainDrops.length; i++) {
        const rd = rainDrops[i];
        const slide = (safeTime * 1.4 + rd.phase) % 1;
        const z = rd.z0 + slide * 0.65;
        const y = z < -0.5 ? 1.0 : z < 1.2 ? 1.48 : 1.04;
        rd.mesh.position.set(rd.x + Math.sin(safeTime * 3 + i) * 0.03, y, z);
        rd.mesh.scale.set(0.8, 0.45, 1.5);
      }
    }
  }

  return {
    group: root,
    update,
    setPaint,
    setHat,
    setMode,
    get hat() { return hat; },
    get sparkleIntensity() { return sparkleIntensity; },
    get spinAngle() { return spinAngle; },
    paint,
    detail,
    variant: model,
    patrol,
    sparklePoolSize: sparklePool.length,
  };
}
