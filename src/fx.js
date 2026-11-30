import * as THREE from 'three';
import { glowTexture } from './glow.js';
import { clamp } from './sim.js';

const RAINBOW = [0xff3b5c, 0xff9a3b, 0xffe23b, 0x4fe3a0, 0x4fb3ff, 0xb07bff, 0xff5fa2];

/** Bounded rainbow trail behind the car; intensity grows with combo; slow fade; no penalty. */
export function createSparkleTrail(scene, { count = 28 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const alphas = new Float32Array(count);
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.7,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);

  let cursor = 0;
  let intensity = 0;
  const color = new THREE.Color();

  function setIntensity(v) {
    intensity = clamp(Number.isFinite(v) ? v : 0, 0, 1);
  }

  function push(x, y, z, dt) {
    // slow fade
    for (let i = 0; i < count; i++) alphas[i] = Math.max(0, alphas[i] - dt * 0.8);

    if (intensity > 0.01) {
      const i = cursor++ % count;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y + 0.2;
      positions[i * 3 + 2] = z;
      color.set(RAINBOW[cursor % RAINBOW.length]);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      alphas[i] = clamp(intensity, 0, 1);
    }

    for (let i = 0; i < count; i++) {
      const a = alphas[i];
      // store fade in color brightness
      const base = RAINBOW[(i + cursor) % RAINBOW.length];
      color.set(base);
      colors[i * 3] = color.r * a;
      colors[i * 3 + 1] = color.g * a;
      colors[i * 3 + 2] = color.b * a;
      if (a <= 0.001) positions[i * 3 + 1] = -999;
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return { setIntensity, push, get intensity() { return intensity; }, get count() { return count; } };
}

/** Happy finish confetti; bounded pool; no flashing; soft. */
export function createConfetti(scene, { count = 160 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const lifes = new Float32Array(count);
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.6,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);

  let cursor = 0;
  const color = new THREE.Color();

  function burst(x, y, z) {
    const palette = [0xff3b5c, 0xff9a3b, 0xffe23b, 0x4fe3a0, 0x4fb3ff, 0xb07bff, 0xff5fa2, 0xffffff];
    for (let k = 0; k < count; k++) {
      const i = cursor++ % count;
      const a = (k / count) * Math.PI * 2;
      const spd = 3 + (k % 5);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y + 1;
      positions[i * 3 + 2] = z;
      velocities[i * 3] = Math.cos(a) * spd;
      velocities[i * 3 + 1] = 4 + (k % 4);
      velocities[i * 3 + 2] = Math.sin(a) * spd;
      lifes[i] = 1.4 + (k % 5) * 0.1;
      color.set(palette[k % palette.length]);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  function update(dt) {
    for (let i = 0; i < count; i++) {
      if (lifes[i] <= 0) continue;
      lifes[i] -= dt;
      if (lifes[i] <= 0) { positions[i * 3 + 1] = -999; continue; }
      velocities[i * 3 + 1] -= 6 * dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  return { burst, update, get count() { return count; } };
}
