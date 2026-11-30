import * as THREE from 'three';
import { ROAD, roadPoint } from './road.js';
import { glowSprite, glowTexture } from './glow.js';
import { hash } from './rand.js';

const COUNT = 14;
const SPACING = 52;
const FIRST = 80;
const MAX_PARTICLES = 180;
const COLLECT_RADIUS = 3.2;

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

export function createStars(scene, { onCollect } = {}) {
  const group = new THREE.Group();
  scene.add(group);

  const geometry = makeStarGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0xffa400,
    emissiveIntensity: 0.85,
    metalness: 0.35,
    roughness: 0.25,
  });

  const items = [];
  let furthest = FIRST + SPACING * (COUNT - 1);
  let seed = 1;

  for (let i = 0; i < COUNT; i++) {
    const itemGroup = new THREE.Group();
    const mesh = new THREE.Mesh(geometry, material);
    itemGroup.add(mesh);

    const glow = glowSprite(0xffc93a, 3.4, 0.8);
    itemGroup.add(glow);

    const offset = pickOffset(seed++);
    const item = {
      group: itemGroup,
      s: FIRST + i * SPACING,
      offset,
      drawOffset: offset,
      phase: hash(i + 17) * Math.PI * 2,
    };
    group.add(itemGroup);
    items.push(item);
  }

  // Sparkle burst pool.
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
  const burstPalette = [0xffd23f, 0xfff4c6, 0xff5fa2, 0x6ff6ff];
  const color = new THREE.Color();

  function burst(x, y, z) {
    for (let n = 0; n < 26; n++) {
      const i = particleCursor++ % MAX_PARTICLES;
      lifes[i] = 0.9 + Math.random() * 0.45;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y + 0.3;
      positions[i * 3 + 2] = z;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 6;
      velocities[i * 3] = Math.cos(angle) * speed;
      velocities[i * 3 + 1] = 2.5 + Math.random() * 5;
      velocities[i * 3 + 2] = Math.sin(angle) * speed;

      color.set(burstPalette[Math.floor(Math.random() * burstPalette.length)]);
      baseColors[i * 3] = colors[i * 3] = color.r;
      baseColors[i * 3 + 1] = colors[i * 3 + 1] = color.g;
      baseColors[i * 3 + 2] = colors[i * 3 + 2] = color.b;
    }
  }

  const point = new THREE.Vector3();

  function recycle(item) {
    furthest += SPACING;
    item.s = furthest;
    item.offset = pickOffset(seed++);
    item.drawOffset = item.offset;
  }

  function update(dt, s, carOffset, time) {
    for (const item of items) {
      if (s - item.s > 22) recycle(item);

      const ahead = item.s - s;

      // Gentle magnetism so a toddler's rough steering still lands the star.
      if (ahead > 2 && ahead < 16 && Math.abs(carOffset - item.drawOffset) < 5) {
        item.drawOffset += (carOffset - item.drawOffset) * (1 - Math.exp(-dt * 2.4));
      }

      if (Math.abs(item.s - s) < 2.2 && Math.abs(carOffset - item.drawOffset) < COLLECT_RADIUS) {
        roadPoint(item.s, item.drawOffset, point);
        burst(point.x, 1.9, point.z);
        item.group.visible = false;
        if (onCollect) onCollect();
        recycle(item);
        continue;
      }

      item.group.visible = ahead < 80 && ahead > -18;
      if (!item.group.visible) continue;

      roadPoint(item.s, item.drawOffset, point);
      item.group.position.set(point.x, 1.9 + Math.sin(time * 2 + item.phase) * 0.25, point.z);
      item.group.rotation.y = time * 1.8 + item.phase;
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (lifes[i] <= 0) continue;

      lifes[i] -= dt;
      if (lifes[i] <= 0) {
        positions[i * 3 + 1] = -999;
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
        continue;
      }

      velocities[i * 3 + 1] -= 10 * dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;

      const fade = Math.min(1, lifes[i] * 1.4);
      colors[i * 3] = baseColors[i * 3] * fade;
      colors[i * 3 + 1] = baseColors[i * 3 + 1] * fade;
      colors[i * 3 + 2] = baseColors[i * 3 + 2] * fade;
    }

    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.color.needsUpdate = true;
  }

  return { update };
}
