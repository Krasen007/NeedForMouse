import * as THREE from 'three';
import { ROAD, CIRCUIT_LENGTH, roadPoint } from './road.js';
import { glowSprite, glowTexture } from './glow.js';
import { hash } from './rand.js';
import { clamp } from './sim.js';

export const COUNT = 14;
export const SPACING = 52;
export const FIRST = 80;
export const COLLECT_RADIUS = 4.0;
export const MAX_PARTICLES = 180;
export const BURST_COUNT = 26;

function makeStarGeometry() {
  const shape = new THREE.Shape();
  const spikes = 5;
  const outer = 1;
  const inner = 0.46;

  for (let i = 0; i < spikes * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geometry.center();
  return geometry;
}

function pickOffset(seed) {
  const side = hash(seed * 1.7) > 0.5 ? 1 : -1;
  return side * (2.2 + hash(seed * 0.9 + 3.3) * 2.5);
}

/** Gentle arc sweep across curves; deterministic; keeps star inside drivable road. */
function arcOffset(item) {
  const t = (item.s % CIRCUIT_LENGTH) / CIRCUIT_LENGTH;
  return Math.sin(t * Math.PI * 2 + item.phase) * 0.9;
}

export function createStars(scene, { onCollect } = {}) {
  const group = new THREE.Group();
  scene.add(group);

  const geometry = makeStarGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0xffa400,
    emissiveIntensity: 0.9,
    metalness: 0.35,
    roughness: 0.25,
  });

  const items = [];
  let furthest = FIRST + SPACING * (COUNT - 1);
  let seed = 1;
  let mapSeed = 1;
  let burstScale = 1;

  function place(item, s, seedVal) {
    item.s = s;
    const sv = seedVal + mapSeed * 101;
    const base = pickOffset(sv);
    const arc = Math.sin(((s % CIRCUIT_LENGTH) / CIRCUIT_LENGTH) * Math.PI * 2 + hash(mapSeed + 7) * Math.PI * 2) * 0.9;
    item.offset = clamp(base + arc, -(ROAD.driveHalf - 1), ROAD.driveHalf - 1);
    item.drawOffset = item.offset;
    item.phase = hash(sv + 17) * Math.PI * 2;
  }

  for (let i = 0; i < COUNT; i++) {
    const itemGroup = new THREE.Group();
    const mesh = new THREE.Mesh(geometry, material);
    itemGroup.add(mesh);
    const glow = glowSprite(0xffc93a, 3.4, 0.8);
    itemGroup.add(glow);

    const item = { group: itemGroup, s: FIRST + i * SPACING, offset: 0, drawOffset: 0, phase: 0, collected: false };
    place(item, item.s, seed++);
    group.add(itemGroup);
    items.push(item);
  }

  // Sparkle burst pool (bounded).
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const baseColors = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const lifes = new Float32Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) positions[i * 3 + 1] = -999;

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));

  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      size: 0.55,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  particles.frustumCulled = false;
  scene.add(particles);

  let particleCursor = 0;
  const burstPalette = [0xffd23f, 0xfff4c6, 0xff5fa2, 0x6ff6ff, 0xb7ff4d, 0xff9a4d];
  const color = new THREE.Color();

  function burst(x, y, z, count = BURST_COUNT) {
    const n = Math.min(Math.round(count * clamp(burstScale, 1, 3)), MAX_PARTICLES);
    for (let k = 0; k < n; k++) {
      const i = particleCursor++ % MAX_PARTICLES;
      const r1 = hash(particleCursor * 1.3 + k * 7.1);
      const r2 = hash(particleCursor * 2.7 + k * 3.7);
      const r3 = hash(particleCursor * 5.9 + k * 11.3);
      const r4 = hash(particleCursor * 0.7 + k * 13.7);

      lifes[i] = 0.9 + r1 * 0.45;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y + 0.3;
      positions[i * 3 + 2] = z;

      const angle = r2 * Math.PI * 2;
      const speed = 2.5 + r3 * 6;
      velocities[i * 3] = Math.cos(angle) * speed;
      velocities[i * 3 + 1] = 2.5 + r4 * 5;
      velocities[i * 3 + 2] = Math.sin(angle) * speed;

      color.set(burstPalette[Math.floor(r1 * burstPalette.length) % burstPalette.length]);
      baseColors[i * 3] = colors[i * 3] = color.r;
      baseColors[i * 3 + 1] = colors[i * 3 + 1] = color.g;
      baseColors[i * 3 + 2] = colors[i * 3 + 2] = color.b;
    }
  }

  const point = new THREE.Vector3();

  function recycle(item) {
    furthest += SPACING;
    // adapt to closed circuit; deterministic
    place(item, furthest, seed++);
    item.collected = false;
    item.group.visible = false;
  }

  function update(dt, s, carOffset, time) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const carOff = clamp(Number.isFinite(carOffset) ? carOffset : 0, -ROAD.driveHalf, ROAD.driveHalf);
    const now = Number.isFinite(time) ? time : 0;
    const sSafe = Number.isFinite(s) ? s : 0;

    for (const item of items) {
      if (sSafe - item.s > 22) recycle(item);

      const ahead = item.s - sSafe;

      // gentle arc magnetism + wider generous pickup
      if (ahead > 2 && ahead < 16 && Math.abs(carOff - item.drawOffset) < 5) {
        item.drawOffset += (carOff - item.drawOffset) * (1 - Math.exp(-safeDt * 2.4));
      }

      if (!item.collected && Math.abs(item.s - sSafe) < 2.2 && Math.abs(carOff - item.drawOffset) < COLLECT_RADIUS) {
        roadPoint(item.s, item.drawOffset, point);
        burst(point.x, 1.9, point.z);
        item.collected = true;
        item.group.visible = false;
        if (onCollect) onCollect();
        recycle(item);
        continue;
      }

      const visible = ahead < 80 && ahead > -18;
      item.group.visible = visible;
      if (!visible) continue;

      // render offset includes gentle arc; clamp inside road
      const drawOff = clamp(item.drawOffset + arcOffset(item) * 0.3, -ROAD.driveHalf, ROAD.driveHalf);
      roadPoint(item.s, drawOff, point);
      item.group.position.set(point.x, 1.9 + Math.sin(now * 2 + item.phase) * 0.25, point.z);
      item.group.rotation.y = now * 1.8 + item.phase;
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (lifes[i] <= 0) continue;
      lifes[i] -= safeDt;
      if (lifes[i] <= 0) {
        positions[i * 3 + 1] = -999;
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
        continue;
      }
      velocities[i * 3 + 1] -= 10 * safeDt;
      positions[i * 3] += velocities[i * 3] * safeDt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * safeDt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * safeDt;
      const fade = Math.min(1, lifes[i] * 1.4);
      colors[i * 3] = baseColors[i * 3] * fade;
      colors[i * 3 + 1] = baseColors[i * 3 + 1] * fade;
      colors[i * 3 + 2] = baseColors[i * 3 + 2] * fade;
    }

    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.color.needsUpdate = true;
  }

  function reset(nextSeed = mapSeed) {
    mapSeed = Number.isFinite(nextSeed) ? nextSeed : mapSeed;
    furthest = FIRST + SPACING * (COUNT - 1);
    seed = 1;
    particleCursor = 0;
    burstScale = 1;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.collected = false;
      place(item, FIRST + i * SPACING, seed++);
      item.group.visible = false;
      roadPoint(item.s, item.drawOffset, point);
      item.group.position.set(point.x, 1.9, point.z);
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      lifes[i] = 0;
      positions[i * 3 + 1] = -999;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
      velocities[i * 3] = velocities[i * 3 + 1] = velocities[i * 3 + 2] = 0;
      baseColors[i * 3] = baseColors[i * 3 + 1] = baseColors[i * 3 + 2] = 0;
    }
    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.color.needsUpdate = true;
  }

  function setBurstScale(v) {
    burstScale = clamp(Number.isFinite(v) ? v : 1, 1, 3);
  }

  function setMap(map) {
    if (map && Number.isFinite(map.seed)) mapSeed = map.seed;
    reset(mapSeed);
  }

  return {
    update,
    reset,
    setBurstScale,
    setMap,
    items,
    get count() { return items.length; },
    get furthest() { return furthest; },
    get seed() { return seed; },
    get particleCursor() { return particleCursor; },
    COLLECT_RADIUS,
    COUNT,
    SPACING,
    FIRST,
  };
}
