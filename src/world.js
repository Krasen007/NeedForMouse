import * as THREE from 'three';
import { ROAD, CIRCUIT_LENGTH, roadPoint } from './road.js';
import { glowSprite } from './glow.js';
import { hash } from './rand.js';

export const CHUNK = 26;
const TREE_POOL = 96;
const HOUSE_POOL = 14;
const LAMP_POOL = 44;
const BALLOON_COUNT = 6;
const CLOUD_COUNT = 7;
const PROP_POOL = 20;
const HELPER_COUNT = 4;

const FOG_DAY = 0xffe2c2;
const FOG_DUSK = 0x2a2448;

const HOUSE_COLORS = [
  0xffd166, 0xff8fab, 0x8ad2ff, 0xb8f26a, 0xffb26b, 0xc9a7ff, 0x7ee8c0,
];

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function makeSky(mode = 'day') {
  const geometry = new THREE.SphereGeometry(900, 48, 32);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);

  const day = mode === 'day';
  const top = new THREE.Color(day ? '#3aa8e8' : '#09071a');
  const mid = new THREE.Color(day ? '#8ce8f5' : '#241046');
  const horizon = new THREE.Color(day ? '#ffe4b8' : '#b8297c');
  const below = new THREE.Color(day ? '#5fc49a' : '#141a2e');
  const color = new THREE.Color();

  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 900;
    if (y >= 0) {
      color.copy(horizon).lerp(mid, smoothstep(0.0, 0.34, y)).lerp(top, smoothstep(0.3, 0.92, y));
    } else {
      color.copy(horizon).lerp(below, smoothstep(0.0, 0.45, -y));
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    toneMapped: false,
    depthWrite: false,
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

function makeSun(mode = 'day') {
  const group = new THREE.Group();
  if (mode === 'day') {
    const halo = glowSprite(0xffe39a, 230, 0.55);
    const core = glowSprite(0xfffbe8, 70, 1);
    group.add(halo, core);
  } else {
    const halo = glowSprite(0xc7d8ff, 180, 0.32);
    const core = glowSprite(0xf4f8ff, 55, 0.95);
    group.add(halo, core);
  }
  return group;
}

function makeStarsDusk(scene) {
  const count = 140;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = hash(i + 11) * Math.PI * 2;
    const r = 420 + hash(i + 29) * 360;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = 120 + hash(i + 37) * 420;
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 3.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.95,
    fog: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  return points;
}

function makeMountains() {
  const group = new THREE.Group();
  const geometry = new THREE.ConeGeometry(1, 1, 5, 1);

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + hash(i) * 0.25;
    const distance = 430 + hash(i + 40) * 210;
    const height = 110 + hash(i + 80) * 150;
    const width = 170 + hash(i + 120) * 170;

    const color = new THREE.Color().setHSL(
      0.72 + hash(i + 2) * 0.06,
      0.32 + hash(i + 6) * 0.12,
      0.28 + hash(i + 5) * 0.1,
    );
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.scale.set(width, height, width);
    mesh.position.set(Math.cos(angle) * distance, height / 2 - 20, Math.sin(angle) * distance);
    mesh.rotation.y = hash(i + 9) * Math.PI;
    group.add(mesh);
  }

  return group;
}

function instanced(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

function makeScenery(scene, getSeed = () => 1) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const trunkGeometry = new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6);
  trunkGeometry.translate(0, 1.3, 0);
  const pineGeometryA = new THREE.ConeGeometry(1.8, 2.9, 7);
  pineGeometryA.translate(0, 3.6, 0);
  const pineGeometryB = new THREE.ConeGeometry(1.35, 2.5, 7);
  pineGeometryB.translate(0, 5.35, 0);

  const houseGeometry = new THREE.BoxGeometry(1, 1, 1);
  const roofGeometry = new THREE.ConeGeometry(0.78, 1, 4);
  roofGeometry.rotateY(Math.PI / 4);

  const postGeometry = new THREE.CylinderGeometry(0.09, 0.13, 5.2, 6);
  postGeometry.translate(0, 2.6, 0);
  const bulbGeometry = new THREE.SphereGeometry(0.3, 10, 8);

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const foliageMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const houseMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2340, roughness: 0.9, flatShading: true });
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x1b1a28, roughness: 0.7, metalness: 0.4 });
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const propGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.9, 8);
  propGeo.translate(0, 0.45, 0);
  const propMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true });

  const barrierGeo = new THREE.BoxGeometry(0.65, 0.85, 2.6);
  barrierGeo.translate(0, 0.425, 0);
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, flatShading: true });

  const DEBRIS_POOL = 64;
  const BARRIER_POOL = 40;
  const debrisGeo = new THREE.BoxGeometry(0.55, 0.45, 0.62);
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true });
  const debris = instanced(debrisGeo, debrisMat, DEBRIS_POOL);
  const debrisState = Array.from({ length: DEBRIS_POOL }, () => ({
    x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, life: 0,
  }));
  let debrisCursor = 0;
  const brokenKeys = new Set();
  const destructibles = [];
  const trackSamples = [];

  function rebuildTrackSamples() {
    trackSamples.length = 0;
    const pt = new THREE.Vector3();
    for (let i = 0; i < 64; i++) {
      roadPoint((i / 64) * CIRCUIT_LENGTH, 0, pt);
      trackSamples.push(pt.x, pt.z);
    }
  }

  function isTooCloseToTrack(px, pz, minDist = ROAD.halfWidth + 4.5) {
    if (trackSamples.length === 0) rebuildTrackSamples();
    const minSq = minDist * minDist;
    for (let i = 0; i < trackSamples.length; i += 2) {
      const dx = px - trackSamples[i];
      const dz = pz - trackSamples[i + 1];
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  }

  const trunks = instanced(trunkGeometry, trunkMaterial, TREE_POOL);
  const pinesA = instanced(pineGeometryA, foliageMaterial, TREE_POOL);
  const pinesB = instanced(pineGeometryB, foliageMaterial, TREE_POOL);
  const houses = instanced(houseGeometry, houseMaterial, HOUSE_POOL);
  const roofs = instanced(roofGeometry, roofMaterial, HOUSE_POOL);
  const posts = instanced(postGeometry, postMaterial, LAMP_POOL);
  const bulbs = instanced(bulbGeometry, bulbMaterial, LAMP_POOL);
  const props = instanced(propGeo, propMat, PROP_POOL);
  const barriers = instanced(barrierGeo, barrierMat, BARRIER_POOL);

  scene.add(trunks, pinesA, pinesB, houses, roofs, posts, bulbs, props, barriers, debris);

  const lampGlows = [];
  for (let i = 0; i < LAMP_POOL; i++) {
    const glow = glowSprite(0xffffff, 3.6, 0.85);
    glow.visible = false;
    scene.add(glow);
    lampGlows.push(glow);
  }

  let lastChunk = NaN;

  function placeTree(px, pz, rotation, scale, squash) {
    const i = trunks.count;
    dummy.position.set(px, 0, pz);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(scale, scale * squash, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    pinesA.setMatrixAt(i, dummy.matrix);
    pinesB.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.33 + hash(px * 0.37) * 0.05, 0.42, 0.22 + hash(pz * 0.21) * 0.12);
    trunks.setColorAt(i, color);
    color.setHSL(0.3 + hash(pz * 0.31) * 0.08, 0.5 + hash(px * 0.13) * 0.12, 0.32 + hash(px + pz) * 0.12);
    pinesA.setColorAt(i, color);
    pinesB.setColorAt(i, color);

    trunks.count = i + 1;
    pinesA.count = i + 1;
    pinesB.count = i + 1;
  }

  function placeHouse(px, pz, rotation, width, depth, height) {
    const i = houses.count;

    dummy.position.set(px, height / 2, pz);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);

    const roofHeight = 1.6 + hash(px * 0.7) * 1.2;
    dummy.position.set(px, height + roofHeight / 2, pz);
    dummy.scale.set(width * 1.12, roofHeight, depth * 1.12);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);

    color.set(HOUSE_COLORS[Math.floor(hash(pz * 0.9) * HOUSE_COLORS.length)]);
    houses.setColorAt(i, color);

    houses.count = i + 1;
    roofs.count = i + 1;
  }

  function placeLamp(px, pz, index, hue) {
    const i = posts.count;
    dummy.position.set(px, 0, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(px, 5.35, pz);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);

    color.set(hue);
    bulbs.setColorAt(i, color);

    const glow = lampGlows[index];
    glow.visible = true;
    glow.position.set(px, 5.35, pz);
    glow.material.color.set(hue);

    posts.count = i + 1;
    bulbs.count = i + 1;
  }

  let mode = 'day';
  let bumpS = -9999;
  let bumpLateral = 0;
  let wobble = 0;
  let lastHitBurstS = -9999;
  const hitPt = new THREE.Vector3();

  function spawnDebrisBurst(sAt, latAt, palette) {
    roadPoint(sAt, latAt, hitPt);
    const side = latAt >= 0 ? 1 : -1;
    for (let j = 0; j < 4; j++) {
      const idx = debrisCursor++ % DEBRIS_POOL;
      const d = debrisState[idx];
      const h1 = hash(sAt * 0.7 + j * 13);
      const h2 = hash(sAt * 1.1 + j * 19);
      d.x = hitPt.x + (h1 - 0.5) * 0.7;
      d.y = 0.35 + h2 * 0.45;
      d.z = hitPt.z + (h2 - 0.5) * 0.7;
      d.vx = side * (2.8 + h1 * 4.5) + (h2 - 0.5) * 3.5;
      d.vy = 4.0 + h2 * 4.2;
      d.vz = (h1 - 0.5) * 4.5;
      d.rx = h1 * Math.PI;
      d.ry = h2 * Math.PI;
      d.life = 0.85;
      color.set(palette[(j + Math.floor(h1 * palette.length)) % palette.length]);
      debris.setColorAt(idx, color);
    }
    if (debris.instanceColor) debris.instanceColor.needsUpdate = true;
  }

  function hit(s, lateral) {
    bumpS = Number.isFinite(s) ? s : bumpS;
    bumpLateral = Number.isFinite(lateral) ? lateral : bumpLateral;
    wobble = 1;
    let destroyedAny = false;
    for (const item of destructibles) {
      if (brokenKeys.has(item.key)) continue;
      if (Math.abs(item.s - bumpS) < 3.6 && Math.abs(item.lateral - bumpLateral) < 2.2) {
        brokenKeys.add(item.key);
        destroyedAny = true;
        spawnDebrisBurst(item.s, item.lateral, item.palette);
      }
    }
    if (destroyedAny) {
      lastChunk = NaN;
      return true;
    }
    if (Math.abs(bumpS - lastHitBurstS) > 4.5) {
      lastHitBurstS = bumpS;
      const side = bumpLateral >= 0 ? 1 : -1;
      spawnDebrisBurst(bumpS + 1.5, side * ROAD.driveHalf, [0xff5fa2, 0x00e5ff, 0xffd23f, 0xd8dce8]);
    }
    return false;
  }

  function updateDebris() {
    let active = 0;
    const dt = 1 / 60;
    for (let i = 0; i < DEBRIS_POOL; i++) {
      const d = debrisState[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      d.vy -= 14 * dt;
      d.x += d.vx * dt;
      d.y = Math.max(0.12, d.y + d.vy * dt);
      d.z += d.vz * dt;
      d.rx += 7 * dt;
      d.ry += 5 * dt;
      if (d.y <= 0.13 && d.vy < 0) d.vy = -d.vy * 0.35;
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rx, d.ry, 0);
      dummy.scale.setScalar(Math.max(0.01, d.life));
      dummy.updateMatrix();
      debris.setMatrixAt(active++, dummy.matrix);
    }
    debris.count = active;
    if (active > 0) debris.instanceMatrix.needsUpdate = true;
  }

  function update(s, time = 0) {
    updateDebris();
    const chunk = Math.floor((Number.isFinite(s) ? s : 0) / CHUNK);
    if (chunk === lastChunk) {
      wobble = Math.max(0, wobble - 0.02);
      const t = Number.isFinite(time) ? time : 0;
      for (let i = 0; i < trunks.count; i++) {
        trunks.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        dummy.rotation.z = Math.sin(t * 1.2 + i) * 0.02 + (wobble * 0.05);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        pinesA.setMatrixAt(i, dummy.matrix);
        pinesB.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < props.count; i++) {
        props.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        const squish = 1 + Math.sin(t * 8 + i) * 0.03 + wobble * 0.08;
        dummy.scale.setScalar(dummy.scale.x > 0 ? (0.8 + (i % 3) * 0.1) * squish : squish);
        dummy.updateMatrix();
        props.setMatrixAt(i, dummy.matrix);
      }
      if (trunks.count) trunks.instanceMatrix.needsUpdate = true;
      if (props.count) props.instanceMatrix.needsUpdate = true;
      return;
    }
    lastChunk = chunk;

    trunks.count = pinesA.count = pinesB.count = 0;
    houses.count = roofs.count = 0;
    posts.count = bulbs.count = 0;
    props.count = 0;
    barriers.count = 0;
    destructibles.length = 0;
    for (const glow of lampGlows) glow.visible = false;

    const firstChunk = chunk - 2;
    const lastChunkIndex = chunk + Math.ceil((ROAD.ahead + 60) / CHUNK);
    let lampIndex = 0;

    const point = new THREE.Vector3();

    for (let k = firstChunk; k <= lastChunkIndex; k++) {
      for (const side of [-1, 1]) {
        const mapSeed = Number.isFinite(getSeed()) ? getSeed() : 1;
        const seed = k * 13 + (side > 0 ? 5 : 1) + mapSeed * 1000;
        const sProp = k * CHUNK + 3 + hash(seed) * (CHUNK - 6);

        if (hash(seed + 2) < 0.11) {
          if (houses.count >= HOUSE_POOL) continue;
          const lateral = side * (21 + hash(seed + 3) * 12);
          roadPoint(sProp, lateral, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 6.5)) {
            placeHouse(
              point.x,
              point.z,
              hash(seed + 4) * Math.PI * 2,
              4.4 + hash(seed + 5) * 2.4,
              4 + hash(seed + 6) * 2.2,
              2.6 + hash(seed + 7) * 1.4,
            );
          }
        } else if (trunks.count < TREE_POOL) {
          const lateral = side * (16 + hash(seed + 8) * 20);
          roadPoint(sProp, lateral, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 4.8)) {
            const nearBump = Math.abs(sProp - bumpS) < 6 && Math.sign(lateral) === Math.sign(bumpLateral || lateral);
            const squash = nearBump ? 1 - wobble * 0.12 : 1;
            placeTree(
              point.x,
              point.z,
              hash(seed + 9) * Math.PI * 2,
              0.8 + hash(seed + 10) * 0.8,
              0.85 + hash(seed + 11) * 0.4 + (squash - 1) * 0.3,
            );
          }
        }

        if (hash(seed + 12) < 0.55 && trunks.count < TREE_POOL) {
          const s2 = k * CHUNK + hash(seed + 13) * CHUNK;
          const lateral = side * (26 + hash(seed + 14) * 22);
          roadPoint(s2, lateral, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 4.8)) {
            placeTree(
              point.x,
              point.z,
              hash(seed + 15) * Math.PI * 2,
              0.65 + hash(seed + 16) * 0.6,
              0.9 + hash(seed + 17) * 0.3,
            );
          }
        }
      }

      if (k % 2 === 0 && lampIndex + 2 <= LAMP_POOL) {
        for (const side of [-1, 1]) {
          const sLamp = k * CHUNK + 8;
          roadPoint(sLamp, side * (ROAD.halfWidth + 1.7), point);
          const hue = mode === 'dusk'
            ? ((k / 2) % 2 === 0 ? 0xff2f7e : 0x00e5ff)
            : ((k / 2) % 2 === 0 ? 0xff4fa3 : 0x4fe3ff);
          placeLamp(point.x, point.z, lampIndex, hue);
          lampIndex++;
        }
      }

      if (barriers.count < BARRIER_POOL && hash(k + 57) < 0.75) {
        const side = hash(k + 63) > 0.5 ? 1 : -1;
        const sB = k * CHUNK + 14;
        const latB = side * (ROAD.driveHalf - 0.15);
        const keyB = `b:${k}:${side}`;
        if (!brokenKeys.has(keyB)) {
          roadPoint(sB, latB, point);
          dummy.position.set(point.x, 0, point.z);
          dummy.rotation.set(0, hash(k * 5 + side) * 0.25, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          barriers.setMatrixAt(barriers.count, dummy.matrix);
          color.set(k % 2 === 0 ? 0xff5fa2 : 0xffd23f);
          barriers.setColorAt(barriers.count, color);
          barriers.count++;
          destructibles.push({ key: keyB, s: sB, lateral: latB, palette: [0xff5fa2, 0xffd23f, 0xffffff, 0x00e5ff] });
        }
      }

      if (props.count < PROP_POOL && hash(k + 91) < 0.45) {
        for (const side of [-1, 1]) {
          if (props.count >= PROP_POOL) break;
          const sP = k * CHUNK + 10 + hash(k * 7 + side) * 8;
          roadPoint(sP, side * (ROAD.halfWidth + 0.8), point);
          dummy.position.set(point.x, 0, point.z);
          dummy.rotation.set(0, hash(k + side) * Math.PI, 0);
          const sc = 0.8 + hash(k * 3 + side) * 0.5;
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          props.setMatrixAt(props.count, dummy.matrix);
          color.set([0xff8fab, 0x8ad2ff, 0xffd23f, 0xb7ff4d][(k + (side > 0 ? 1 : 0)) % 4]);
          props.setColorAt(props.count, color);
          props.count++;
        }
      }
    }

    for (const mesh of [trunks, pinesA, pinesB, houses, roofs, posts, bulbs, props, barriers]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function reset() {
    lastChunk = NaN;
    wobble = 0;
    bumpS = -9999;
    brokenKeys.clear();
    destructibles.length = 0;
    rebuildTrackSamples();
    for (const d of debrisState) { d.life = 0; d.y = -999; }
    update(0, 0);
  }

  function setMode(next) { mode = next === 'dusk' ? 'dusk' : 'day'; lastChunk = NaN; }

  return { update, reset, hit, setMode };
}

function makeBalloons(scene) {
  const palette = ['#ff5fa2', '#4fe3ff', '#ffd23f', '#b7ff4d', '#b07bff', '#ff9a4d'];
  const envelopeGeometry = new THREE.SphereGeometry(1, 16, 12);
  const basketGeometry = new THREE.BoxGeometry(0.9, 0.7, 0.9);
  const items = [];

  for (let i = 0; i < BALLOON_COUNT; i++) {
    const group = new THREE.Group();
    const envelope = new THREE.Mesh(
      envelopeGeometry,
      new THREE.MeshStandardMaterial({ color: palette[i], roughness: 0.4, metalness: 0.05 }),
    );
    envelope.scale.set(2.4, 2.8, 2.4);
    group.add(envelope);

    const basket = new THREE.Mesh(
      basketGeometry,
      new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.9 }),
    );
    basket.position.y = -3.7;
    group.add(basket);

    group.scale.setScalar(1.3);
    scene.add(group);

    items.push({
      group,
      s: 150 + i * 120,
      lateral: (i % 2 === 0 ? -1 : 1) * (28 + hash(i + 30) * 55),
      height: 21 + (i % 3) * 5,
      phase: hash(i + 40) * Math.PI * 2,
    });
  }

  const point = new THREE.Vector3();

  function update(s, time) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (s - item.s > 45) {
        item.s += 120 * BALLOON_COUNT;
        item.lateral = (hash(item.s * 0.1) > 0.5 ? -1 : 1) * (28 + hash(item.s * 0.2) * 55);
      }
      roadPoint(item.s, item.lateral, point);
      item.group.position.set(
        point.x,
        item.height + Math.sin(time * 0.6 + item.phase) * 1.6,
        point.z,
      );
      item.group.rotation.y = Math.sin(time * 0.25 + item.phase) * 0.3;
    }
  }

  return { update, setMode() {} };
}

function makeClouds(scene) {
  const geometry = new THREE.SphereGeometry(1, 10, 8);
  const material = new THREE.MeshStandardMaterial({ color: 0xffe0d0, roughness: 1, flatShading: true });
  const items = [];
  let mode = 'day';

  for (let i = 0; i < CLOUD_COUNT; i++) {
    const group = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(geometry, material);
      const scale = 5 + hash(i * 7 + j) * 5;
      puff.scale.set(scale, scale * 0.55, scale * 0.8);
      puff.position.set((j - 1.5) * 6 + hash(i + j) * 3, hash(i * 3 + j) * 3, hash(i * 5 + j) * 4);
      group.add(puff);
    }
    group.scale.setScalar(1.4);
    scene.add(group);
    items.push({
      group,
      s: 160 + i * 100,
      lateral: (hash(i + 50) > 0.5 ? -1 : 1) * (30 + hash(i + 60) * 110),
      height: 42 + hash(i + 70) * 16,
      drift: hash(i + 80) * 0.02,
    });
  }

  const point = new THREE.Vector3();

  function update(s, time) {
    for (const item of items) {
      if (s - item.s > 80) {
        item.s += 100 * CLOUD_COUNT;
        item.lateral = (hash(item.s * 0.3) > 0.5 ? -1 : 1) * (30 + hash(item.s * 0.7) * 110);
      }
      roadPoint(item.s, item.lateral, point);
      item.group.position.set(point.x + Math.sin(time * item.drift) * 4, item.height, point.z);
    }
  }

  function setMode(next) { mode = next === 'dusk' ? 'dusk' : 'day'; material.color.setHex(mode === 'day' ? 0xffe0d0 : 0xa8b4d8); }

  return { update, setMode };
}

export function createWorld(scene) {
  scene.fog = new THREE.Fog(FOG_DAY, 120, 720);

  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x6fb98a, 1.25);
  const key = new THREE.DirectionalLight(0xfff0d0, 2.1);
  key.position.set(90, 120, 40);
  const rim = new THREE.DirectionalLight(0xbfe0ff, 0.7);
  rim.position.set(-70, 50, -90);
  scene.add(hemi, key, rim);

  let mode = 'day';
  let mapSeed = 1;
  let sky = makeSky(mode);
  let sun = makeSun(mode);
  const duskStars = makeStarsDusk(scene);
  const mountains = makeMountains();
  scene.add(sky, sun, mountains);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshStandardMaterial({ color: 0x6fb98a, roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  scene.add(ground);

  const scenery = makeScenery(scene, () => mapSeed);
  const balloons = makeBalloons(scene);
  const clouds = makeClouds(scene);
  const helpers = [];
  const helperGeo = new THREE.SphereGeometry(0.9, 12, 10);
  for (let i = 0; i < HELPER_COUNT; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(helperGeo, new THREE.MeshStandardMaterial({ color: [0xffc3dd, 0xc9f4ff, 0xfff2a8, 0xc8ffbf][i % 4], roughness: 0.7 }));
    body.scale.set(1, 1.1, 1);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), body.material);
    head.position.y = 1.1;
    g.add(head);
    const earGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const e1 = new THREE.Mesh(earGeo, body.material); e1.position.set(-0.22, 1.55, 0); g.add(e1);
    const e2 = new THREE.Mesh(earGeo, body.material); e2.position.set(0.22, 1.55, 0); g.add(e2);
    scene.add(g);
    helpers.push({ g, s: 120 + i * 240, side: i % 2 === 0 ? -1 : 1, phase: i * 0.7 });
  }

  const point = new THREE.Vector3();

  function applyMode(nextMode) {
    mode = nextMode === 'dusk' ? 'dusk' : 'day';
    const day = mode === 'day';
    scene.fog.color.setHex(day ? FOG_DAY : FOG_DUSK);
    scene.fog.near = day ? 120 : 90;
    scene.fog.far = day ? 720 : 560;
    hemi.color.setHex(day ? 0xfff1dc : 0x8ea0ff);
    hemi.groundColor.setHex(day ? 0x6fb98a : 0x3b5a5a);
    hemi.intensity = day ? 1.25 : 0.82;
    key.color.setHex(day ? 0xfff0d0 : 0xbfd0ff);
    key.intensity = day ? 2.1 : 0.9;
    rim.color.setHex(day ? 0xbfe0ff : 0x89a8ff);
    rim.intensity = day ? 0.7 : 0.9;
    ground.material.color.setHex(day ? 0x6fb98a : 0x466a5e);

    scene.remove(sky);
    scene.remove(sun);
    sky = makeSky(mode);
    sun = makeSun(mode);
    scene.add(sky, sun);
    duskStars.visible = !day;
    scenery.setMode?.(mode);
    balloons.setMode?.(mode);
    clouds.setMode?.(mode);
  }

  function update(s, time) {
    roadPoint(s, 0, point);
    sky.position.set(point.x, 0, point.z);
    const sunOffset = mode === 'day' ? { x: 260, y: 168, z: -640 } : { x: 200, y: 185, z: -520 };
    sun.position.set(point.x + sunOffset.x, sunOffset.y, point.z + sunOffset.z);
    mountains.position.set(point.x, 0, point.z);
    ground.position.x = point.x;
    ground.position.z = point.z;

    scenery.update(s, time);
    balloons.update(s, time);
    clouds.update(s, time);
    for (const h of helpers) {
      while (s - h.s > 60) h.s += CIRCUIT_LENGTH;
      roadPoint(h.s, h.side * (ROAD.halfWidth + 2.2), point);
      const cheer = Math.max(0, 1 - Math.abs(h.s - s) / 18);
      h.g.position.set(point.x, 0.9 + Math.sin(time * 2 + h.phase) * 0.08 + cheer * 0.35, point.z);
      h.g.rotation.y = Math.sin(time * 3 + h.phase) * 0.25;
      h.g.scale.setScalar(1 + cheer * 0.08);
    }
  }

  function reset(nextSeed = mapSeed) {
    mapSeed = Number.isFinite(nextSeed) ? nextSeed : mapSeed;
    scenery.reset();
    for (let i = 0; i < helpers.length; i++) {
      helpers[i].s = 120 + i * 240 + hash(mapSeed + i * 13) * 40;
      helpers[i].side = (i + Math.floor(hash(mapSeed + i) * 2)) % 2 === 0 ? -1 : 1;
    }
    update(0, 0);
  }

  function setMap(map) {
    if (map && Number.isFinite(map.seed)) mapSeed = map.seed;
    reset(mapSeed);
  }

  applyMode('day');

  return { update, reset, setMode: applyMode, setMap, hit: scenery.hit, get mode() { return mode; }, get mapSeed() { return mapSeed; } };
}
