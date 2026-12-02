import * as THREE from 'three';
import { glowTexture } from './glow.js';
import { clamp } from './sim.js';
import { hash } from './rand.js';
import { FX_COLORS } from './palette.js';

const RAINBOW = FX_COLORS.rainbow;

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

export function createSpeedLines(scene, { count = 48 } = {}) {
  const local = new Array(count);
  for (let i = 0; i < count; i++) {
    local[i] = { x: (hash(i + 1) - 0.5) * 16, y: 0.8 + hash(i + 2) * 4.5, z: -20 - hash(i + 3) * 70, v: 22 + hash(i + 4) * 35 };
  }
  const positions = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const base = new THREE.Vector3();

  function update(dt, speed, camera) {
    const s = Math.min(1, Math.max(0, ((Number.isFinite(speed) ? speed : 0) - 22) / 10));
    material.opacity = s * 0.28;
    points.visible = s > 0.01;
    if (!points.visible) return;
    camera.getWorldDirection(dir);
    right.crossVectors(dir, camera.up).normalize();
    up.copy(camera.up).normalize();
    base.copy(camera.position).addScaledVector(dir, 12);
    for (let i = 0; i < count; i++) {
      const p = local[i];
      p.z += p.v * dt * (0.5 + s);
      if (p.z > 8) { p.z = -80 - hash(i + p.z) * 15; p.x = (hash(i + p.x + 9) - 0.5) * 16; p.y = 0.8 + hash(i + p.y + 7) * 4.5; }
      positions[i * 3] = base.x + right.x * p.x + up.x * p.y + dir.x * p.z;
      positions[i * 3 + 1] = base.y + right.y * p.x + up.y * p.y + dir.y * p.z;
      positions[i * 3 + 2] = base.z + right.z * p.x + up.z * p.y + dir.z * p.z;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  return { update };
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
    const palette = [...FX_COLORS.rainbow, FX_COLORS.sparkle];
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

/** Dusk rooster-tail mist from the rear tires; bounded deterministic pool. */
export function createTireSpray(scene, { count = 40 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const lifes = new Float32Array(count);
  const maxLifes = new Float32Array(count);
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.55,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);

  let cursor = 0;
  let emitClock = 0;
  let emitTick = 0;
  const color = new THREE.Color();

  function emit(x, y, z, vx, vy, vz, life) {
    const i = cursor++ % count;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    velocities[i * 3] = vx;
    velocities[i * 3 + 1] = vy;
    velocities[i * 3 + 2] = vz;
    lifes[i] = life;
    maxLifes[i] = life;
  }

  function update(dt, { active = false, x = 0, z = 0, yaw = 0, speed = 0 } = {}) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    const safeSpeed = Number.isFinite(speed) ? speed : 0;

    if (active && safeSpeed > 22) {
      emitClock += safeDt;
      const interval = 0.018;
      const cos = Math.cos(Number.isFinite(yaw) ? yaw : 0);
      const sin = Math.sin(Number.isFinite(yaw) ? yaw : 0);
      while (emitClock >= interval) {
        emitClock -= interval;
        emitTick++;
        const burst = 1 + Math.min(2, Math.floor((safeSpeed - 22) / 14));
        for (let k = 0; k < burst; k++) {
          for (const side of [-1, 1]) {
            const lx = side * 0.82;
            const lz = 1.55;
            const wx = x + cos * lx + sin * lz;
            const wz = z - sin * lx + cos * lz;
            const h1 = hash(emitTick * 7 + side * 3 + k * 11);
            const h2 = hash(emitTick * 13 + side * 5 + k * 17);
            const h3 = hash(emitTick * 19 + side * 7 + k * 23);
            const back = 4.2 + h1 * 3.2;
            emit(
              wx + (h2 - 0.5) * 0.35,
              0.16 + h3 * 0.22,
              wz + (h1 - 0.5) * 0.35,
              sin * back + cos * (h2 - 0.5) * 2.4,
              1.7 + h2 * 2.0,
              cos * back - sin * (h2 - 0.5) * 2.4,
              0.42 + h3 * 0.34,
            );
          }
        }
      }
    } else {
      emitClock = 0;
    }

    for (let i = 0; i < count; i++) {
      if (lifes[i] <= 0) {
        if (positions[i * 3 + 1] !== -999) positions[i * 3 + 1] = -999;
        continue;
      }
      lifes[i] -= safeDt;
      if (lifes[i] <= 0) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      const drag = 1 - Math.min(0.9, safeDt * 2.2);
      velocities[i * 3] *= drag;
      velocities[i * 3 + 2] *= drag;
      velocities[i * 3 + 1] -= 3.6 * safeDt;
      positions[i * 3] += velocities[i * 3] * safeDt;
      positions[i * 3 + 1] = Math.max(0.03, positions[i * 3 + 1] + velocities[i * 3 + 1] * safeDt);
      positions[i * 3 + 2] += velocities[i * 3 + 2] * safeDt;
      const fade = lifes[i] / maxLifes[i];
      color.setHex(0xcdeeff).multiplyScalar(fade * 0.8);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return { update, get count() { return count; } };
}

/** High-speed 3D rain streaks for Miami night mode; bounded pool; deterministic. */
export function createRain(scene, { count = 240 } = {}) {
  const drops = new Array(count);
  for (let i = 0; i < count; i++) {
    drops[i] = {
      x: (hash(i * 3 + 1) - 0.5) * 38,
      y: hash(i * 3 + 2) * 18,
      z: (hash(i * 3 + 3) - 0.5) * 44,
      vy: 26 + hash(i + 7) * 14,
      len: 0.7 + hash(i + 13) * 0.7,
    };
  }
  const positions = new Float32Array(count * 2 * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.LineBasicMaterial({
    color: FX_COLORS.rain,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    fog: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);

  let enabled = false;
  const dir = new THREE.Vector3();
  const base = new THREE.Vector3();

  function setEnabled(v) {
    enabled = !!v;
    lines.visible = enabled;
  }

  function update(dt, camera) {
    if (!enabled || !camera) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    camera.getWorldDirection(dir);
    base.copy(camera.position).addScaledVector(dir, 14);
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y -= d.vy * safeDt;
      if (d.y < -1) d.y += 19;
      const wx = base.x + d.x;
      const wy = Math.max(0.05, d.y);
      const wz = base.z + d.z;
      const o = i * 6;
      positions[o] = wx;
      positions[o + 1] = wy;
      positions[o + 2] = wz;
      positions[o + 3] = wx - dir.x * d.len * 0.6;
      positions[o + 4] = wy + d.len;
      positions[o + 5] = wz - dir.z * d.len * 0.6;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  return { setEnabled, update, get enabled() { return enabled; } };
}
