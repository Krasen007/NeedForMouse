import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowSprite, glowTexture } from './glow.js';
import { clamp } from './sim.js';

/**
 * A chunky low-poly coupe built to the hard points below, following the
 * procedural-car workflow: one measured chassis, fitted panels, glazing set
 * in a surround, recessed lamp housings and wheels that carry the same
 * steering value as the body. Player and traffic share CAR dimensions +
 * wheel anchors; traffic reduces panel/tread/lamp detail but keeps roofline,
 * wheel openings and headlamp signature. Friendly, rounded, unbranded.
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

/**
 * One measured chassis, four distinct body kits. Wheelbase, track, tire size
 * and wheel anchors stay shared; only the panel silhouette changes.
 * Arrays are [width, height, depth, x, y, z].
 */
const BODY_STYLES = {
  coupe: {
    tub: [2.3, 0.62, 4.35, 0, 0.8, 0],
    hood: [2.05, 0.24, 1.35, 0, 1.1, -1.45],
    cabin: [1.86, 0.66, 1.85, 0, 1.4, 0.35],
    roof: [1.7, 0.14, 1.6, 0, 1.74, 0.35],
    splitter: [2.2, 0.1, 0.5, 0, 0.48, -2.12],
    diffuser: [2.1, 0.16, 0.32, 0, 0.52, 2.16],
    noseZ: -2.16,
    tailZ: 2.19,
    headY: 0.98,
    tailY: 0.98,
    headX: 0.68,
    headW: 0.62,
    headInnerW: 0.5,
    tailW: 1.6,
    archX: 1.08,
    archW: 0.24,
    archH: 0.24,
    archD: 1.05,
    pillars: [[-0.88, 1.44, -0.5], [0.88, 1.44, -0.5]],
    skirts: { x: 1.17, len: 2.6 },
    wing: { w: 2, h: 0.09, d: 0.55, y: 1.45, z: 2, postX: 0.72, postY: 1.24, postZ: 1.98 },
    mirrors: { x: 1.06, y: 1.3, z: -0.1 },
    stripe: {
      x: [-0.32, 0.32], y: 1.19, z: -1.45, w: 0.16, h: 0.02, d: 1.3,
      roofX: [-0.3, 0.3], roofY: 1.82, roofZ: 0.35, roofW: 0.14, roofD: 1.5,
    },
    exhaust: { x: [-0.62, 0.62], y: 0.48, z: 2.22, r: 0.09 },
    hatY: 1.85,
  },
  hatch: {
    tub: [2.14, 0.72, 3.82, 0, 0.84, 0],
    hood: [1.95, 0.22, 1.02, 0, 1.22, -1.36],
    cabin: [1.78, 0.8, 1.95, 0, 1.5, 0.28],
    roof: [1.64, 0.13, 1.72, 0, 1.92, 0.28],
    splitter: [2, 0.09, 0.44, 0, 0.5, -1.94],
    diffuser: [1.96, 0.15, 0.3, 0, 0.54, 1.9],
    noseZ: -1.98,
    tailZ: 1.94,
    headY: 1,
    tailY: 1.03,
    headX: 0.62,
    headW: 0.52,
    headInnerW: 0.42,
    tailW: 1.42,
    archX: 1.04,
    archW: 0.22,
    archH: 0.22,
    archD: 0.98,
    pillars: [[-0.82, 1.56, -0.54], [0.82, 1.56, -0.54]],
    skirts: { x: 1.08, len: 2.3 },
    wing: { w: 1.82, h: 0.08, d: 0.38, y: 1.57, z: 1.8, postX: 0.64, postY: 1.42, postZ: 1.78 },
    mirrors: { x: 0.99, y: 1.42, z: -0.12 },
    stripe: {
      x: [-0.28, 0.28], y: 1.31, z: -1.36, w: 0.13, h: 0.02, d: 0.95,
      roofX: [-0.26, 0.26], roofY: 1.99, roofZ: 0.28, roofW: 0.12, roofD: 1.55,
    },
    exhaust: { x: [-0.52, 0.52], y: 0.52, z: 1.96, r: 0.075 },
    roofRack: { x: 0.58, y: 2.02, z: 0.28, len: 1.35, w: 0.06, h: 0.06 },
    hatY: 1.96,
  },
  muscle: {
    tub: [2.38, 0.58, 4.66, 0, 0.78, 0],
    hood: [2.18, 0.22, 1.82, 0, 1.08, -1.62],
    cabin: [1.8, 0.55, 1.46, 0, 1.32, 0.52],
    roof: [1.66, 0.12, 1.26, 0, 1.62, 0.52],
    splitter: [2.28, 0.09, 0.56, 0, 0.46, -2.34],
    diffuser: [2.2, 0.16, 0.32, 0, 0.52, 2.32],
    noseZ: -2.38,
    tailZ: 2.35,
    headY: 0.94,
    tailY: 0.96,
    headX: 0.72,
    headW: 0.66,
    headInnerW: 0.54,
    tailW: 1.82,
    archX: 1.14,
    archW: 0.28,
    archH: 0.26,
    archD: 1.1,
    pillars: [[-0.84, 1.37, -0.16], [0.84, 1.37, -0.16]],
    skirts: { x: 1.21, len: 2.8 },
    wing: { w: 2.12, h: 0.1, d: 0.64, y: 1.36, z: 2.18, postX: 0.78, postY: 1.15, postZ: 2.16 },
    mirrors: { x: 1.1, y: 1.21, z: 0.1 },
    stripe: {
      x: [-0.36, 0.36], y: 1.17, z: -1.62, w: 0.18, h: 0.02, d: 1.7,
      roofX: [-0.32, 0.32], roofY: 1.69, roofZ: 0.52, roofW: 0.16, roofD: 1.15,
    },
    exhaust: { x: [-0.82, 0.82], y: 0.46, z: 2.4, r: 0.11 },
    hoodScoop: { w: 0.86, h: 0.11, d: 0.62, y: 1.16, z: -1.35 },
    hatY: 1.74,
  },
  pickup: {
    tub: [2.24, 0.68, 4.52, 0, 0.84, 0],
    hood: [2, 0.22, 1.28, 0, 1.15, -1.58],
    cabin: [1.82, 0.74, 1.62, 0, 1.48, -0.18],
    roof: [1.68, 0.13, 1.42, 0, 1.9, -0.18],
    splitter: [2.08, 0.09, 0.46, 0, 0.52, -2.22],
    diffuser: [2.04, 0.16, 0.32, 0, 0.55, 2.22],
    noseZ: -2.26,
    tailZ: 2.24,
    headY: 1.02,
    tailY: 1.03,
    headX: 0.66,
    headW: 0.56,
    headInnerW: 0.46,
    tailW: 1.5,
    archX: 1.09,
    archW: 0.24,
    archH: 0.24,
    archD: 1.02,
    pillars: [[-0.84, 1.52, -0.82], [0.84, 1.52, -0.82]],
    skirts: { x: 1.12, len: 2.4 },
    wing: null,
    mirrors: { x: 1.12, y: 1.38, z: -0.52 },
    stripe: {
      x: [-0.3, 0.3], y: 1.27, z: -1.58, w: 0.14, h: 0.02, d: 1.12,
      roofX: [-0.28, 0.28], roofY: 1.97, roofZ: -0.18, roofW: 0.12, roofD: 1.2,
    },
    exhaust: { x: [0.7], y: 0.52, z: 2.3, r: 0.085 },
    bed: {
      floor: [1.72, 0.08, 1.45, 0, 1.18, 1.33],
      railX: 0.82, railY: 1.24, railZ: 1.33, railLen: 1.55,
      tailgate: [1.74, 0.2, 0.08, 0, 1.16, 2.26],
    },
    hatY: 1.95,
  },
};

/** Capped gentle under-car sparkle. */
export const SPARKLE_CAP = 0.5;
export const SPARKLE_POOL = 8;

const ROLL_MAX = 0.42;
const WHEEL_MAX = 1.05 * 1.0;

function rounded(w, h, d, radius = 0.1, segments = 3) {
  return new RoundedBoxGeometry(w, h, d, segments, radius);
}

export const CAR_PAINTS = [0xff2f7e, 0x4fe3ff, 0xffd23f, 0x7ee8c0, 0xb07bff, 0xff8fab];
export const CAR_HATS = ['none', 'star', 'heart', 'flower'];

export function createCar(scene, { detail = 'player', paint: paintColor, variant = 'coupe' } = {}) {
  const lowDetail = detail === 'traffic';
  const playerOnly = detail === 'player';
  const model = CAR_VARIANTS.includes(variant) ? variant : 'coupe';
  const style = BODY_STYLES[model];
  const seg = lowDetail ? 1 : 3;

  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  scene.add(root);

  const paint = new THREE.MeshStandardMaterial({
    color: paintColor ?? (lowDetail ? 0x7ee8c0 : CAR_PAINTS[0]),
    roughness: 0.34,
    metalness: 0.18,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xd8ff4d,
    roughness: 0.4,
    metalness: 0.12,
    emissive: 0x243300,
    emissiveIntensity: 0.5,
  });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1a2e, roughness: 0.12, metalness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x12121c, roughness: 0.8, metalness: 0.05 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xdfe9ff, roughness: 0.25, metalness: 0.8 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.65, metalness: 0.3 });
  const headlight = new THREE.MeshStandardMaterial({
    color: 0xfffbe8,
    emissive: 0xffe9a8,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  const taillight = new THREE.MeshStandardMaterial({
    color: 0xff3355,
    emissive: 0xff1f45,
    emissiveIntensity: 1.9,
    roughness: 0.35,
  });

  function add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    visual.add(mesh);
    return mesh;
  }

  function bodyPart(part, material, radius = 0.1, detailSeg = seg) {
    const [w, h, d, x, y, z] = part;
    return add(rounded(w, h, d, radius, detailSeg), material, x, y, z);
  }

  bodyPart(style.tub, paint, 0.18);
  bodyPart(style.hood, paint, 0.09);
  bodyPart(style.cabin, glass, 0.15);
  bodyPart(style.roof, paint, 0.055);
  bodyPart(style.splitter, accent, 0.04);
  bodyPart(style.diffuser, trim, 0.05);

  if (!lowDetail) {
    for (const x of [-style.skirts.x, style.skirts.x]) {
      add(rounded(0.16, 0.12, style.skirts.len, 0.05), accent, x, 0.5, 0);
    }
    if (style.wing) {
      add(rounded(style.wing.w, style.wing.h, style.wing.d, 0.035), paint, 0, style.wing.y, style.wing.z);
      for (const x of [-style.wing.postX, style.wing.postX]) {
        add(rounded(0.12, 0.35, 0.12, 0.03), trim, x, style.wing.postY, style.wing.postZ);
      }
    }
    for (const x of [-style.mirrors.x, style.mirrors.x]) {
      add(rounded(0.3, 0.12, 0.14, 0.04), accent, x, style.mirrors.y, style.mirrors.z);
    }
    for (const x of style.stripe.x) {
      add(new THREE.BoxGeometry(style.stripe.w, style.stripe.h, style.stripe.d), accent, x, style.stripe.y, style.stripe.z);
    }
    for (const x of style.stripe.roofX) {
      add(new THREE.BoxGeometry(style.stripe.roofW, style.stripe.h, style.stripe.roofD), accent, x, style.stripe.roofY, style.stripe.roofZ);
    }

    const exhaustGeo = new THREE.CylinderGeometry(style.exhaust.r, style.exhaust.r, 0.2, 8);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const x of style.exhaust.x) {
      const tip = new THREE.Mesh(exhaustGeo, trim);
      tip.position.set(x, style.exhaust.y, style.exhaust.z);
      visual.add(tip);
    }

    for (const x of [-style.archX, style.archX]) {
      for (const z of [-CAR.wheelbase / 2, CAR.wheelbase / 2]) {
        add(rounded(style.archW, style.archH, style.archD, 0.06, 2), trim, x, 0.68, z);
      }
    }
    for (const [x, y, z] of style.pillars) {
      add(rounded(0.08, 0.48, 0.08, 0.02, 2), trim, x, y, z);
    }

    if (style.roofRack) {
      const rack = style.roofRack;
      for (const x of [-rack.x, rack.x]) {
        add(rounded(rack.w, rack.h, rack.len, 0.02, 2), trim, x, rack.y, rack.z);
      }
    }
    if (style.hoodScoop) {
      const scoop = style.hoodScoop;
      add(rounded(scoop.w, scoop.h, scoop.d, 0.04, 2), trim, 0, scoop.y, scoop.z);
    }
    if (style.bed) {
      const bed = style.bed;
      bodyPart(bed.floor, trim, 0.03);
      for (const x of [-bed.railX, bed.railX]) {
        add(rounded(0.08, 0.12, bed.railLen, 0.03, 2), paint, x, bed.railY, bed.railZ);
      }
      bodyPart(bed.tailgate, paint, 0.025);
    }
  }

  add(rounded(style.headW, 0.17, 0.09, 0.035, seg), trim, -style.headX, style.headY, style.noseZ);
  add(rounded(style.headW, 0.17, 0.09, 0.035, seg), trim, style.headX, style.headY, style.noseZ);
  add(rounded(style.headInnerW, 0.1, 0.07, 0.03, seg), headlight, -style.headX, style.headY, style.noseZ - 0.04);
  add(rounded(style.headInnerW, 0.1, 0.07, 0.03, seg), headlight, style.headX, style.headY, style.noseZ - 0.04);
  add(rounded(style.tailW, 0.1, 0.07, 0.03, seg), taillight, 0, style.tailY, style.tailZ);

  const headBeams = [];
  if (!lowDetail) {
    const headGlowL = glowSprite(0xfff0bd, 1.7, 0.9);
    headGlowL.position.set(-style.headX, style.headY, style.noseZ - 0.12);
    const headGlowR = glowSprite(0xfff0bd, 1.7, 0.9);
    headGlowR.position.set(style.headX, style.headY, style.noseZ - 0.12);
    const tailGlow = glowSprite(0xff2a4e, 2.1, 0.8);
    tailGlow.position.set(0, style.tailY, style.tailZ + 0.11);
    visual.add(headGlowL, headGlowR, tailGlow);

    const beamGeo = new THREE.ConeGeometry(1.6, 9, 14, 1, true);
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
    for (const x of [-style.headX, style.headX]) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(x, style.headY - 0.26, style.noseZ - 4.54);
      beam.visible = false;
      visual.add(beam);
      headBeams.push(beam);
    }
  }

  // Wheels: shared geometry, per-corner pivot for steering + spin group; anchors = CAR.
  const tireSeg = lowDetail ? 12 : 20;
  const tireGeo = new THREE.CylinderGeometry(CAR.tireRadius, CAR.tireRadius, CAR.tireWidth, tireSeg);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, CAR.tireWidth + 0.02, lowDetail ? 8 : 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, CAR.tireWidth + 0.05, 8);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels = [];
  const rotorGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x8894a8, roughness: 0.3, metalness: 0.85 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xff2f7e, roughness: 0.4, metalness: 0.2 });
  function addWheel(x, z, steerable) {
    const pivot = new THREE.Group();
    pivot.position.set(x, CAR.tireRadius, z);
    const spin = new THREE.Group();
    pivot.add(spin);
    spin.add(new THREE.Mesh(tireGeo, rubber));
    spin.add(new THREE.Mesh(rimGeo, rim));
    spin.add(new THREE.Mesh(hubGeo, accent));
    if (!lowDetail) {
      const rotor = new THREE.Mesh(rotorGeo, rotorMat);
      spin.add(rotor);
    }
    root.add(pivot);
    wheels.push({ pivot, spin, steerable });
  }
  const halfTrack = CAR.track / 2;
  const halfBase = CAR.wheelbase / 2;
  addWheel(-halfTrack, -halfBase, true);
  addWheel(halfTrack, -halfBase, true);
  addWheel(-halfTrack, halfBase, false);
  addWheel(halfTrack, halfBase, false);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, style.hatY, 0.2);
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

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x05040c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;

  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 6.4),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x2fe8ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.05;
  root.add(shadow, underglow);

  // Bounded under-car sparkle pool (reuses glowTexture); intensity from steer + lateral velocity; capped.
  const sparklePool = [];
  if (playerOnly) {
    for (let i = 0; i < SPARKLE_POOL; i++) {
      const s = glowSprite(0xfff0bd, 0.7, 0);
      s.renderOrder = 2;
      root.add(s);
      sparklePool.push(s);
    }
  }

  // Animated raindrops on the car body during night rain
  const rainDrops = [];
  if (playerOnly) {
    const dropGeo = new THREE.SphereGeometry(0.032, 6, 4);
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
    for (const b of headBeams) b.visible = dusk;
    for (const d of rainDrops) d.mesh.visible = dusk;
    paint.roughness = dusk ? 0.14 : 0.34;
    paint.metalness = dusk ? 0.36 : 0.18;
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
    const rdt = Number.isFinite(renderDt) ? renderDt : (Number.isFinite(dt) ? dt : 0);

    root.position.set(safeX, 0, safeZ);
    root.rotation.y = safeYaw;

    visual.position.y = 0.014 * Math.sin(safeTime * 11);
    visual.rotation.z = clamp(-safeSteer * 0.22, -0.22 * ROLL_MAX, 0.22 * ROLL_MAX);
    visual.rotation.x = -0.012 * Math.cos(safeTime * 9);

    // Wheel steering uses the same steering value (camera/roll aligned); clamped.
    const wheelAngle = clamp(safeSteer * 1.05, -WHEEL_MAX, WHEEL_MAX);

    // Wheel spin from simulated distance; render-only.
    const simDist = Number.isFinite(spinDistance) ? spinDistance
      : Number.isFinite(distance) ? distance
        : null;
    if (simDist !== null) {
      spinAngle = -simDist / CAR.tireRadius;
    } else {
      const safeSpeed = Number.isFinite(speed) ? speed : 0;
      spinAngle -= (safeSpeed / CAR.tireRadius) * rdt;
    }
    if (!Number.isFinite(spinAngle)) spinAngle = 0;

    for (const wheel of wheels) {
      wheel.spin.rotation.x = spinAngle;
      if (wheel.steerable) wheel.pivot.rotation.y = wheelAngle;
    }

    // Gentle capped sparkle; tiny movements still produce feedback.
    const lat = Number.isFinite(lateralVelocity) ? lateralVelocity : 0;
    const rawIntensity = clamp(Math.abs(lat) * 0.02 + Math.abs(safeSteer) * 0.35 + sparkleBoost, 0, SPARKLE_CAP);
    // smooth + cap
    sparkleIntensity += (rawIntensity - sparkleIntensity) * (1 - Math.exp(-rdt * 14));
    if (!Number.isFinite(sparkleIntensity)) sparkleIntensity = 0;
    const inten = clamp(sparkleIntensity, 0, SPARKLE_CAP);

    for (let i = 0; i < sparklePool.length; i++) {
      const sp = sparklePool[i];
      const angle = (i / sparklePool.length) * Math.PI * 2 + safeTime * 3;
      const r = 1.4 + 0.3 * Math.sin(safeTime * 8 + i);
      sp.position.set(Math.cos(angle) * r, 0.08 + 0.06 * Math.sin(safeTime * 12 + i), Math.sin(angle) * r * 1.3);
      // gentle, low rate, capped; no full-screen noise
      const flick = 0.55 + 0.45 * Math.sin(safeTime * 18 + i * 1.7);
      sp.material.opacity = clamp(inten * flick, 0, SPARKLE_CAP);
      sp.visible = inten > 0.001;
    }

    // underglow pulses gently with motion, capped
    underglow.material.opacity = clamp(0.42 + inten * 0.15, 0, 0.6);

    if (mode === 'dusk' && rainDrops.length > 0) {
      for (let i = 0; i < rainDrops.length; i++) {
        const rd = rainDrops[i];
        const slide = ((safeTime * 1.4 + rd.phase) % 1);
        const z = rd.z0 + slide * 0.65;
        const y = z < -0.5 ? 1.24 : z < 1.2 ? 1.83 : 1.15;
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
    sparklePoolSize: sparklePool.length,
  };
}
