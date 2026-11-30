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

/** Capped gentle under-car sparkle. */
export const SPARKLE_CAP = 0.5;
export const SPARKLE_POOL = 8;

const ROLL_MAX = 0.42;
const WHEEL_MAX = 1.05 * 1.0;

function rounded(w, h, d, radius = 0.1, segments = 3) {
  return new RoundedBoxGeometry(w, h, d, segments, radius);
}

export function createCar(scene, { detail = 'player', paint: paintColor } = {}) {
  const traffic = detail === 'traffic';
  const seg = traffic ? 1 : 3;

  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  scene.add(root);

  const paint = new THREE.MeshStandardMaterial({
    color: paintColor ?? (traffic ? 0x7ee8c0 : 0xff2f7e),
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

  // Main tub, bonnet and deck.
  add(rounded(CAR.width, 0.62, CAR.length - 0.05, 0.18, seg), paint, 0, 0.8, 0);
  add(rounded(2.05, 0.24, 1.35, 0.09, seg), paint, 0, 1.1, -1.45);

  // Greenhouse set into the tub, with a painted roof skin (roofline preserved).
  add(rounded(1.86, 0.66, 1.85, 0.15, seg), glass, 0, 1.4, 0.35);
  add(rounded(1.7, 0.14, 1.6, 0.055, seg), paint, 0, 1.74, 0.35);

  // Splitter / diffuser keep the silhouette low and wide.
  add(rounded(2.2, 0.1, 0.5, 0.04, seg), accent, 0, 0.48, -2.12);
  add(rounded(2.1, 0.16, 0.32, 0.05, seg), trim, 0, 0.52, 2.16);

  if (!traffic) {
    // Skirts, rear wing, mirrors, racing stripes, exhaust.
    add(rounded(0.16, 0.12, 2.6, 0.05), accent, -1.17, 0.5, 0);
    add(rounded(0.16, 0.12, 2.6, 0.05), accent, 1.17, 0.5, 0);
    add(rounded(2.0, 0.09, 0.55, 0.035), paint, 0, 1.45, 2.0);
    add(rounded(0.12, 0.35, 0.12, 0.03), trim, -0.72, 1.24, 1.98);
    add(rounded(0.12, 0.35, 0.12, 0.03), trim, 0.72, 1.24, 1.98);
    add(rounded(0.3, 0.12, 0.14, 0.04), accent, -1.06, 1.3, -0.1);
    add(rounded(0.3, 0.12, 0.14, 0.04), accent, 1.06, 1.3, -0.1);
    add(new THREE.BoxGeometry(0.16, 0.02, 1.3), accent, -0.32, 1.19, -1.45);
    add(new THREE.BoxGeometry(0.16, 0.02, 1.3), accent, 0.32, 1.19, -1.45);
    add(new THREE.BoxGeometry(0.14, 0.02, 1.5), accent, -0.3, 1.82, 0.35);
    add(new THREE.BoxGeometry(0.14, 0.02, 1.5), accent, 0.3, 1.82, 0.35);
    const exhaustGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 8);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const x of [-0.62, 0.62]) {
      const tip = new THREE.Mesh(exhaustGeo, trim);
      tip.position.set(x, 0.48, 2.22);
      visual.add(tip);
    }
  }

  // Lamps sit in dark housings with a bright inner element (headlamp signature kept).
  add(rounded(0.62, 0.17, 0.09, 0.035, seg), trim, -0.68, 0.98, -2.16);
  add(rounded(0.62, 0.17, 0.09, 0.035, seg), trim, 0.68, 0.98, -2.16);
  add(rounded(0.5, 0.1, 0.07, 0.03, seg), headlight, -0.68, 0.98, -2.2);
  add(rounded(0.5, 0.1, 0.07, 0.03, seg), headlight, 0.68, 0.98, -2.2);
  add(rounded(1.6, 0.1, 0.07, 0.03, seg), taillight, 0, 0.98, 2.19);

  if (!traffic) {
    const headGlowL = glowSprite(0xfff0bd, 1.7, 0.9);
    headGlowL.position.set(-0.68, 0.98, -2.28);
    const headGlowR = glowSprite(0xfff0bd, 1.7, 0.9);
    headGlowR.position.set(0.68, 0.98, -2.28);
    const tailGlow = glowSprite(0xff2a4e, 2.1, 0.8);
    tailGlow.position.set(0, 0.98, 2.3);
    visual.add(headGlowL, headGlowR, tailGlow);
  }

  // Wheels: shared geometry, per-corner pivot for steering + spin group; anchors = CAR.
  const tireSeg = traffic ? 12 : 20;
  const tireGeo = new THREE.CylinderGeometry(CAR.tireRadius, CAR.tireRadius, CAR.tireWidth, tireSeg);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, CAR.tireWidth + 0.02, traffic ? 8 : 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, CAR.tireWidth + 0.05, 8);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels = [];
  function addWheel(x, z, steerable) {
    const pivot = new THREE.Group();
    pivot.position.set(x, CAR.tireRadius, z);
    const spin = new THREE.Group();
    pivot.add(spin);
    spin.add(new THREE.Mesh(tireGeo, rubber));
    spin.add(new THREE.Mesh(rimGeo, rim));
    spin.add(new THREE.Mesh(hubGeo, accent));
    root.add(pivot);
    wheels.push({ pivot, spin, steerable });
  }
  const halfTrack = CAR.track / 2;
  const halfBase = CAR.wheelbase / 2;
  addWheel(-halfTrack, -halfBase, true);
  addWheel(halfTrack, -halfBase, true);
  addWheel(-halfTrack, halfBase, false);
  addWheel(halfTrack, halfBase, false);

  // Ground shadow + neon underglow ride with chassis, not body roll.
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
  if (!traffic) {
    for (let i = 0; i < SPARKLE_POOL; i++) {
      const s = glowSprite(0xfff0bd, 0.7, 0);
      s.renderOrder = 2;
      root.add(s);
      sparklePool.push(s);
    }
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
  }

  return {
    group: root,
    update,
    get sparkleIntensity() { return sparkleIntensity; },
    get spinAngle() { return spinAngle; },
    paint,
    detail: traffic ? 'traffic' : 'player',
    sparklePoolSize: sparklePool.length,
  };
}
