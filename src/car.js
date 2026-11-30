import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowSprite, glowTexture } from './glow.js';

/**
 * A chunky low-poly coupe built to the hard points below, following the
 * procedural-car workflow: one measured chassis, fitted panels, glazing set
 * in a surround, recessed lamp housings and wheels that carry the same
 * steering value as the body.
 */
export const CAR = {
  length: 4.4,
  width: 2.3,
  wheelbase: 2.62,
  track: 1.96,
  tireRadius: 0.5,
  tireWidth: 0.36,
};

function rounded(w, h, d, radius = 0.1, segments = 3) {
  return new RoundedBoxGeometry(w, h, d, segments, radius);
}

export function createCar(scene) {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  scene.add(root);

  const paint = new THREE.MeshStandardMaterial({ color: 0xff2f7e, roughness: 0.3, metalness: 0.35 });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xd8ff4d,
    roughness: 0.35,
    metalness: 0.15,
    emissive: 0x243300,
    emissiveIntensity: 0.6,
  });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1a2e, roughness: 0.06, metalness: 0.92 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x12121c, roughness: 0.8, metalness: 0.05 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xdfe9ff, roughness: 0.2, metalness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.65, metalness: 0.3 });
  const headlight = new THREE.MeshStandardMaterial({
    color: 0xfffbe8,
    emissive: 0xffe9a8,
    emissiveIntensity: 2.1,
    roughness: 0.25,
  });
  const taillight = new THREE.MeshStandardMaterial({
    color: 0xff3355,
    emissive: 0xff1f45,
    emissiveIntensity: 2.2,
    roughness: 0.3,
  });

  function add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    visual.add(mesh);
    return mesh;
  }

  // Main tub, bonnet and deck.
  add(rounded(2.3, 0.62, 4.35, 0.18), paint, 0, 0.8, 0);
  add(rounded(2.05, 0.24, 1.35, 0.09), paint, 0, 1.1, -1.45);

  // Greenhouse set into the tub, with a painted roof skin.
  add(rounded(1.86, 0.66, 1.85, 0.15), glass, 0, 1.4, 0.35);
  add(rounded(1.7, 0.14, 1.6, 0.055), paint, 0, 1.74, 0.35);

  // Splitter, skirts and diffuser keep the silhouette low and wide.
  add(rounded(2.2, 0.1, 0.5, 0.04), accent, 0, 0.48, -2.12);
  add(rounded(0.16, 0.12, 2.6, 0.05), accent, -1.17, 0.5, 0);
  add(rounded(0.16, 0.12, 2.6, 0.05), accent, 1.17, 0.5, 0);
  add(rounded(2.1, 0.16, 0.32, 0.05), trim, 0, 0.52, 2.16);

  // Rear wing on two posts.
  add(rounded(2.0, 0.09, 0.55, 0.035), paint, 0, 1.45, 2.0);
  add(rounded(0.12, 0.35, 0.12, 0.03), trim, -0.72, 1.24, 1.98);
  add(rounded(0.12, 0.35, 0.12, 0.03), trim, 0.72, 1.24, 1.98);

  // Lamps sit in dark housings with a bright inner element.
  add(rounded(0.62, 0.17, 0.09, 0.035), trim, -0.68, 0.98, -2.16);
  add(rounded(0.62, 0.17, 0.09, 0.035), trim, 0.68, 0.98, -2.16);
  add(rounded(0.5, 0.1, 0.07, 0.03), headlight, -0.68, 0.98, -2.2);
  add(rounded(0.5, 0.1, 0.07, 0.03), headlight, 0.68, 0.98, -2.2);
  add(rounded(1.6, 0.1, 0.07, 0.03), taillight, 0, 0.98, 2.19);

  // Mirrors and racing stripes.
  add(rounded(0.3, 0.12, 0.14, 0.04), accent, -1.06, 1.3, -0.1);
  add(rounded(0.3, 0.12, 0.14, 0.04), accent, 1.06, 1.3, -0.1);
  add(new THREE.BoxGeometry(0.16, 0.02, 1.3), accent, -0.32, 1.19, -1.45);
  add(new THREE.BoxGeometry(0.16, 0.02, 1.3), accent, 0.32, 1.19, -1.45);
  add(new THREE.BoxGeometry(0.14, 0.02, 1.5), accent, -0.3, 1.82, 0.35);
  add(new THREE.BoxGeometry(0.14, 0.02, 1.5), accent, 0.3, 1.82, 0.35);

  // Exhaust tips.
  const exhaustGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 8);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const x of [-0.62, 0.62]) {
    const tip = new THREE.Mesh(exhaustGeo, trim);
    tip.position.set(x, 0.48, 2.22);
    visual.add(tip);
  }

  // Lamp glow.
  const headGlowL = glowSprite(0xfff0bd, 1.7, 0.9);
  headGlowL.position.set(-0.68, 0.98, -2.28);
  const headGlowR = glowSprite(0xfff0bd, 1.7, 0.9);
  headGlowR.position.set(0.68, 0.98, -2.28);
  const tailGlow = glowSprite(0xff2a4e, 2.1, 0.8);
  tailGlow.position.set(0, 0.98, 2.3);
  visual.add(headGlowL, headGlowR, tailGlow);

  // Wheels: shared geometry, per-corner pivot for steering and a spin group.
  const tireGeo = new THREE.CylinderGeometry(CAR.tireRadius, CAR.tireRadius, CAR.tireWidth, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, CAR.tireWidth + 0.02, 12);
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

  // Ground shadow and neon underglow ride with the chassis, not the body roll.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x05040c,
      transparent: true,
      opacity: 0.5,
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

  let spinAngle = 0;

  function update({ x, z, yaw, steer, speed, dt, time }) {
    root.position.set(x, 0, z);
    root.rotation.y = yaw;

    visual.position.y = 0.014 * Math.sin(time * 11);
    visual.rotation.z = -steer * 0.22;
    visual.rotation.x = -0.012 * Math.cos(time * 9);

    spinAngle -= (speed / CAR.tireRadius) * dt;
    for (const wheel of wheels) {
      wheel.spin.rotation.x = spinAngle;
      if (wheel.steerable) wheel.pivot.rotation.y = steer * 1.05;
    }
  }

  return { group: root, update };
}
