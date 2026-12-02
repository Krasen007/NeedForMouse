import * as THREE from 'three';
import { ROAD, CIRCUIT_LENGTH, roadPoint, roadYaw, branchInfoAt } from './road.js';
import { glowSprite, glowTexture } from './glow.js';
import { NEON_COLORS, SKY_COLORS } from './palette.js';
import { hash } from './rand.js';

export const CHUNK = 26;
const TREE_POOL = 96;
const HOUSE_POOL = 14;
const LAMP_POOL = 44;
const BALLOON_COUNT = 6;
const CLOUD_COUNT = 7;
const PROP_POOL = 20;
const HELPER_COUNT = 4;
const FAIRY_POOL = TREE_POOL * 5;
const CORNICE_POOL = 64;
const FENCE_POOL = 400;
const UTILITY_POOL = 16;
const BEAM_POOL = 56;
const BEAM_POST_POOL = 20;
const MARQUEE_POOL = 6;
const MONORAIL_START = CIRCUIT_LENGTH * 0.12;
const MONORAIL_END = CIRCUIT_LENGTH * 0.62;
const MONORAIL_STATION_POOL = 2;

const FOG_DAY = SKY_COLORS.fogDay;
const FOG_DUSK = SKY_COLORS.fogDusk;

const HOUSE_COLORS = [
  0xf2a7b0, 0x72c8df, 0xf2dec0, 0x8be0c4, 0xf5c088, 0xc9b2f0, 0xe8b59a,
];
const TOWER_COLORS = [
  0x5ca4d6, 0xd45b58, 0x88b8d8, 0xe6c89a, 0x4d7ca8, 0x9ac4dc,
];

function makeBuildingTexture(kind = 'deco') {
  if (typeof document === 'undefined') return null;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = kind === 'tower' ? '#c8d6e6' : '#f2ede4';
  ctx.fillRect(0, 0, w, h);

  const cols = kind === 'tower' ? 6 : 4;
  const rows = kind === 'tower' ? 16 : 8;
  const padX = kind === 'tower' ? 4 : 6;
  const padY = kind === 'tower' ? 4 : 8;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = hash(r * 17 + c * 31 + (kind === 'tower' ? 7 : 3)) > 0.72;
      ctx.fillStyle = kind === 'tower'
        ? (lit ? '#ffe8a8' : '#233b56')
        : (lit ? '#ffe39c' : '#2c3044');
      ctx.fillRect(c * cw + padX, r * rh + padY, cw - padX * 2, rh - padY * 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBarrierTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff4422' : '#f5f7fa';
    ctx.fillRect(i * 16, 0, 16, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarqueeTexture(label, color) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#050a12';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(7, 7, 498, 114);
  ctx.font = 'bold 52px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePalmCrownGeometry(angleOffset = 0, droop = 0.35) {
  const fronds = 5;
  const positions = [];
  const normals = [];
  const indices = [];
  let vOffset = 0;
  for (let f = 0; f < fronds; f++) {
    const a = angleOffset + (f / fronds) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const pz = ca;
    const len = 3.1;
    const w = 0.55;
    const y0 = 7.1;
    const y1 = 7.45 - droop * 0.4;
    const y2 = 6.55 - droop;
    const pts = [
      [0, y0, 0],
      [ca * len * 0.5 + px * w, y1, sa * len * 0.5 + pz * w],
      [ca * len * 0.5 - px * w, y1, sa * len * 0.5 - pz * w],
      [ca * len, y2, sa * len],
    ];
    for (const p of pts) {
      positions.push(p[0], p[1], p[2]);
      normals.push(0, 1, 0);
    }
    indices.push(vOffset, vOffset + 1, vOffset + 3, vOffset, vOffset + 3, vOffset + 2);
    vOffset += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function makeSky(mode = 'day') {
  const geometry = new THREE.SphereGeometry(900, 48, 32);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);

  const day = mode === 'day';
  const top = new THREE.Color(day ? SKY_COLORS.dayTop : SKY_COLORS.duskTop);
  const mid = new THREE.Color(day ? SKY_COLORS.dayMid : SKY_COLORS.duskMid);
  const horizon = new THREE.Color(day ? SKY_COLORS.dayHorizon : SKY_COLORS.duskHorizon);
  const below = new THREE.Color(day ? SKY_COLORS.dayBelow : SKY_COLORS.duskBelow);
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

  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.34, 7.2, 6);
  trunkGeometry.translate(0, 3.6, 0);
  const pineGeometryA = makePalmCrownGeometry(0.15, 0.2);
  const pineGeometryB = makePalmCrownGeometry(0.75, 0.55);

  const decoTex = makeBuildingTexture('deco');
  const towerTex = makeBuildingTexture('tower');
  const barrierTex = makeBarrierTexture();

  const houseGeometry = new THREE.BoxGeometry(1, 1, 1);
  const roofGeometry = new THREE.BoxGeometry(1.06, 0.16, 1.06);

  const postGeometry = new THREE.CylinderGeometry(0.09, 0.13, 5.2, 6);
  postGeometry.translate(0, 2.6, 0);
  const bulbGeometry = new THREE.SphereGeometry(0.3, 10, 8);

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x7c5a42, roughness: 0.92, flatShading: true });
  const foliageMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, flatShading: true, side: THREE.DoubleSide });
  const houseMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: decoTex, roughness: 0.72, metalness: 0.08 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x3b4458, roughness: 0.75, metalness: 0.15 });
  const towerMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: towerTex,
    roughness: 0.24,
    metalness: 0.72,
    envMapIntensity: 1.5,
  });
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x1b1a28, roughness: 0.6, metalness: 0.5 });
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const propGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.9, 8);
  propGeo.translate(0, 0.45, 0);
  const propMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true });

  const barrierGeo = new THREE.BoxGeometry(0.5, 0.8, 3.4);
  barrierGeo.translate(0, 0.4, 0);
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barrierTex,
    roughness: 0.52,
    metalness: 0.15,
  });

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

  const TOWER_POOL = 24;
  const trunks = instanced(trunkGeometry, trunkMaterial, TREE_POOL);
  const pinesA = instanced(pineGeometryA, foliageMaterial, TREE_POOL);
  const pinesB = instanced(pineGeometryB, foliageMaterial, TREE_POOL);
  const houses = instanced(houseGeometry, houseMaterial, HOUSE_POOL);
  const roofs = instanced(roofGeometry, roofMaterial, HOUSE_POOL);
  const towers = instanced(houseGeometry, towerMaterial, TOWER_POOL);
  const posts = instanced(postGeometry, postMaterial, LAMP_POOL);
  const bulbs = instanced(bulbGeometry, bulbMaterial, LAMP_POOL);
  const props = instanced(propGeo, propMat, PROP_POOL);
  const barriers = instanced(barrierGeo, barrierMat, BARRIER_POOL);

  const broadleafGeo = new THREE.SphereGeometry(2.5, 8, 6);
  broadleafGeo.translate(0, 6.1, 0);
  const broadleafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true });
  const broadleaf = instanced(broadleafGeo, broadleafMat, TREE_POOL);
  const treeKinds = new Uint8Array(TREE_POOL);
  const hiddenMatrix = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);

  const fairyGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const fairyLights = instanced(fairyGeo, fairyMat, FAIRY_POOL);

  const corniceGeo = new THREE.BoxGeometry(1, 0.14, 1);
  const corniceMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const cornices = instanced(corniceGeo, corniceMat, CORNICE_POOL);

  const fencePostGeo = new THREE.BoxGeometry(0.14, 1.1, 0.14);
  fencePostGeo.translate(0, 0.55, 0);
  const fenceRailGeo = new THREE.BoxGeometry(0.08, 0.1, 4.4);
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.7, metalness: 0.05 });
  const fencePosts = instanced(fencePostGeo, fenceMat, FENCE_POOL);
  const fenceRails = instanced(fenceRailGeo, fenceMat, FENCE_POOL);

  const utilityGeo = new THREE.CylinderGeometry(0.12, 0.18, 7.5, 6);
  utilityGeo.translate(0, 3.75, 0);
  const utilityMat = new THREE.MeshStandardMaterial({ color: 0x5a4634, roughness: 0.9, flatShading: true });
  const utilityPoles = instanced(utilityGeo, utilityMat, UTILITY_POOL);
  const wireGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 4);
  wireGeo.rotateX(Math.PI / 2);
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x1a1f28 });
  const wires = instanced(wireGeo, wireMat, UTILITY_POOL);

  const beamGeo = new THREE.BoxGeometry(1.3, 0.5, 12.4);
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x2d3a48,
    roughness: 0.55,
    metalness: 0.4,
    emissive: 0x003b4d,
    emissiveIntensity: 0.5,
  });
  const monorailBeams = instanced(beamGeo, beamMat, BEAM_POOL);
  const monorailPostGeo = new THREE.CylinderGeometry(0.35, 0.5, 10.6, 8);
  monorailPostGeo.translate(0, 5.3, 0);
  const monorailPostMat = new THREE.MeshStandardMaterial({ color: 0x36434f, roughness: 0.7, metalness: 0.25 });
  const monorailPosts = instanced(monorailPostGeo, monorailPostMat, BEAM_POST_POOL);

  const trainMat = new THREE.MeshStandardMaterial({
    color: 0x0d2630,
    roughness: 0.35,
    metalness: 0.55,
    emissive: 0x00a8c8,
    emissiveIntensity: 1.2,
  });
  const trainWindowMat = new THREE.MeshBasicMaterial({ color: 0x9ff8ff, toneMapped: false });
  const trainCars = [];
  for (let t = 0; t < 2; t++) {
    for (let k = 0; k < 3; k++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 6.4), trainMat);
      const windows = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.5, 4.8), trainWindowMat);
      windows.position.y = 0.15;
      car.add(windows);
      const headGlow = glowSprite(0x7ef3ff, 5.5, 0.8);
      headGlow.position.set(0, 0.3, -3.4);
      car.add(headGlow);
      car.visible = false;
      scene.add(car);
      trainCars.push({ mesh: car, train: t, index: k });
    }
  }

  const stationMat = new THREE.MeshStandardMaterial({ color: 0x2f3c48, roughness: 0.6, metalness: 0.35 });
  const stationRoofMat = new THREE.MeshStandardMaterial({ color: 0x0f1f2a, roughness: 0.45, metalness: 0.5, emissive: 0x002a35, emissiveIntensity: 0.35 });
  const stationSignMat = new THREE.MeshBasicMaterial({ color: 0x7ef3ff, toneMapped: false });
  const monorailStations = [];
  for (let i = 0; i < MONORAIL_STATION_POOL; i++) {
    const station = new THREE.Group();
    const platform = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.6, 12), stationMat);
    platform.position.y = 8.0;
    platform.castShadow = true;
    platform.receiveShadow = true;
    station.add(platform);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 12.4), stationRoofMat);
    roof.position.y = 10.4;
    roof.castShadow = true;
    station.add(roof);
    for (const sx of [-3.2, 3.2]) {
      for (const sz of [-4.6, 4.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 8), stationMat);
        post.position.set(sx, 9.2, sz);
        station.add(post);
      }
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.6, 0.2), stationSignMat);
    sign.position.set(0, 10.0, 6.2);
    station.add(sign);
    station.visible = false;
    scene.add(station);
    monorailStations.push(station);
  }

  const marquees = [];
  const marqueeLabels = ['PALM CITY', 'EDEN SHORES', 'MIAMI'];
  for (let i = 0; i < MARQUEE_POOL; i++) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeMarqueeTexture(marqueeLabels[i % marqueeLabels.length], i % 2 === 0 ? NEON_COLORS.cyan : NEON_COLORS.magenta),
        transparent: true,
        toneMapped: false,
        depthWrite: false,
      }),
    );
    sprite.scale.set(15, 3.6, 1);
    sprite.visible = false;
    scene.add(sprite);
    marquees.push(sprite);
  }

  scene.add(
    trunks, pinesA, pinesB, broadleaf, houses, roofs, towers, posts, bulbs, props, barriers, debris,
    fairyLights, cornices, fencePosts, fenceRails, utilityPoles, wires, monorailBeams, monorailPosts,
  );

  for (const mesh of [trunks, pinesA, pinesB, broadleaf, houses, roofs, towers, fencePosts, fenceRails, utilityPoles, monorailBeams, monorailPosts]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }

  const signPoint = new THREE.Vector3();
  const trainPoint = new THREE.Vector3();
  const wireStart = new THREE.Vector3();
  const wireEnd = new THREE.Vector3();

  const lampGlows = [];
  for (let i = 0; i < LAMP_POOL; i++) {
    const glow = glowSprite(0xffffff, 3.6, 0.85);
    glow.visible = false;
    scene.add(glow);
    lampGlows.push(glow);
  }

  const lampPuddles = [];
  const puddleGeo = new THREE.PlaneGeometry(4.6, 9.5);
  for (let i = 0; i < LAMP_POOL; i++) {
    const puddle = new THREE.Mesh(
      puddleGeo,
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        color: 0xffffff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.visible = false;
    scene.add(puddle);
    lampPuddles.push(puddle);
  }

  let lastChunk = NaN;
  let fairyCursor = 0;
  let corniceCursor = 0;

  function placeTree(px, pz, rotation, scale, squash) {
    const i = trunks.count;
    const broad = hash(px * 0.43 + pz * 0.29 + rotation * 0.7) > 0.52;
    treeKinds[i] = broad ? 1 : 0;
    dummy.position.set(px, 0, pz);
    dummy.rotation.set((hash(px * 0.13) - 0.5) * 0.14, rotation, (hash(pz * 0.17) - 0.5) * 0.14);
    dummy.scale.set(scale, scale * squash, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.08 + hash(px * 0.37) * 0.03, 0.34, 0.34 + hash(pz * 0.21) * 0.08);
    trunks.setColorAt(i, color);

    if (broad) {
      pinesA.setMatrixAt(i, hiddenMatrix);
      pinesB.setMatrixAt(i, hiddenMatrix);
      broadleaf.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.29 + hash(px * 0.19) * 0.05, 0.52, 0.28 + hash(pz * 0.23) * 0.09);
      broadleaf.setColorAt(i, color);
    } else {
      pinesA.setMatrixAt(i, dummy.matrix);
      pinesB.setMatrixAt(i, dummy.matrix);
      broadleaf.setMatrixAt(i, hiddenMatrix);
      color.setHSL(0.28 + hash(pz * 0.31) * 0.06, 0.58 + hash(px * 0.13) * 0.12, 0.36 + hash(px + pz) * 0.10);
      pinesA.setColorAt(i, color);
      pinesB.setColorAt(i, color);
    }

    for (let j = 0; j < 5 && fairyCursor < FAIRY_POOL; j++) {
      const a = hash(px * 0.23 + pz * 0.17 + j * 1.7) * Math.PI * 2;
      const radius = (0.28 + hash(px * 0.11 + pz * 0.07 + j) * 0.12) * scale;
      dummy.position.set(
        px + Math.cos(a) * radius,
        (3.9 + hash(px * 0.51 + pz * 0.31 + j) * 2.3) * scale * squash,
        pz + Math.sin(a) * radius,
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.75 + hash(px * 0.61 + pz * 0.41 + j) * 0.5);
      dummy.updateMatrix();
      fairyLights.setMatrixAt(fairyCursor, dummy.matrix);
      color.setHex(j % 2 === 0 ? 0xffd166 : 0x00e5ff);
      fairyLights.setColorAt(fairyCursor, color);
      fairyCursor++;
    }

    trunks.count = i + 1;
    pinesA.count = i + 1;
    pinesB.count = i + 1;
    broadleaf.count = i + 1;
    fairyLights.count = fairyCursor;
  }

  function placeHouse(px, pz, rotation, width, depth, height) {
    const i = houses.count;

    dummy.position.set(px, height / 2, pz);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);

    const roofHeight = 0.65;
    dummy.position.set(px, height + roofHeight / 2, pz);
    dummy.scale.set(width * 1.04, roofHeight, depth * 1.04);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);

    color.set(HOUSE_COLORS[Math.floor(hash(pz * 0.9) * HOUSE_COLORS.length)]);
    houses.setColorAt(i, color);

    if (corniceCursor < CORNICE_POOL) {
      dummy.position.set(px, height + 0.42, pz);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(width * 1.08, 1, depth * 1.08);
      dummy.updateMatrix();
      cornices.setMatrixAt(corniceCursor, dummy.matrix);
      color.setHex(hash(px * 0.37 + pz * 0.61) > 0.5 ? 0x00e5ff : 0xff2f7e);
      cornices.setColorAt(corniceCursor, color);
      corniceCursor++;
    }

    houses.count = i + 1;
    roofs.count = i + 1;
  }

  function placeTower(px, pz, rotation, width, depth, height) {
    if (towers.count >= TOWER_POOL) return;
    const i = towers.count;
    dummy.position.set(px, height / 2, pz);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
    color.set(TOWER_COLORS[Math.floor(hash(px * 0.37 + pz * 0.19) * TOWER_COLORS.length)]);
    towers.setColorAt(i, color);
    towers.count = i + 1;

    for (let t = 0; t < 2 && corniceCursor < CORNICE_POOL; t++) {
      dummy.position.set(px, height - (t === 0 ? 0.7 : height * 0.28), pz);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(width * 1.05, 1, depth * 1.05);
      dummy.updateMatrix();
      cornices.setMatrixAt(corniceCursor, dummy.matrix);
      color.setHex(t === 0 ? 0x00e5ff : 0xff2f7e);
      cornices.setColorAt(corniceCursor, color);
      corniceCursor++;
    }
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

    const puddle = lampPuddles[index];
    puddle.visible = mode === 'dusk';
    puddle.position.set(px, 0.045, pz);
    puddle.material.color.set(hue);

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

  function updateCityMotion(s, t) {
    const spacing = 130;
    const first = Math.floor((s + 40) / spacing);
    for (let i = 0; i < marquees.length; i++) {
      const idx = first + i;
      const signS = idx * spacing;
      const side = idx % 2 === 0 ? -1 : 1;
      const lat = side * (27 + hash(idx * 1.7) * 12);
      roadPoint(signS, lat, signPoint);
      const sprite = marquees[((idx % marquees.length) + marquees.length) % marquees.length];
      sprite.position.set(signPoint.x, 15 + hash(idx * 2.3) * 12, signPoint.z);
      sprite.visible = mode === 'dusk';
    }

    const stationS = [MONORAIL_START, MONORAIL_END];
    for (let i = 0; i < monorailStations.length; i++) {
      const ss = stationS[i] ?? MONORAIL_START;
      roadPoint(ss, 24, signPoint);
      const st = monorailStations[i];
      st.position.set(signPoint.x, 0, signPoint.z);
      st.rotation.y = roadYaw(ss);
      const rel = ((ss - s) % CIRCUIT_LENGTH + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
      st.visible = mode === 'dusk' && (rel < 420 || rel > CIRCUIT_LENGTH - 120);
    }

    const monorailLength = MONORAIL_END - MONORAIL_START;
    const trainTravel = (t * 18) % Math.max(1, monorailLength);
    for (const tc of trainCars) {
      const carS = MONORAIL_START + trainTravel + tc.index * 6.6;
      const rel = ((carS - s) % CIRCUIT_LENGTH + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
      const visible = mode === 'dusk' && carS >= MONORAIL_START && carS <= MONORAIL_END + 6 && (rel < 380 || rel > CIRCUIT_LENGTH - 80);
      tc.mesh.visible = visible;
      if (visible) {
        roadPoint(carS, 24, trainPoint);
        tc.mesh.position.set(trainPoint.x, 12.15, trainPoint.z);
        tc.mesh.rotation.y = roadYaw(carS);
      }
    }
  }

  function update(s, time = 0) {
    updateDebris();
    const t = Number.isFinite(time) ? time : 0;
    updateCityMotion(Number.isFinite(s) ? s : 0, t);
    const chunk = Math.floor((Number.isFinite(s) ? s : 0) / CHUNK);
    if (chunk === lastChunk) {
      wobble = Math.max(0, wobble - 0.02);
      for (let i = 0; i < trunks.count; i++) {
        trunks.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        dummy.rotation.z = Math.sin(t * 1.2 + i) * 0.02 + (wobble * 0.05);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        if (treeKinds[i]) {
          pinesA.setMatrixAt(i, hiddenMatrix);
          pinesB.setMatrixAt(i, hiddenMatrix);
          broadleaf.setMatrixAt(i, dummy.matrix);
        } else {
          pinesA.setMatrixAt(i, dummy.matrix);
          pinesB.setMatrixAt(i, dummy.matrix);
          broadleaf.setMatrixAt(i, hiddenMatrix);
        }
      }
      for (let i = 0; i < props.count; i++) {
        props.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        const squish = 1 + Math.sin(t * 8 + i) * 0.03 + wobble * 0.08;
        dummy.scale.setScalar(dummy.scale.x > 0 ? (0.8 + (i % 3) * 0.1) * squish : squish);
        dummy.updateMatrix();
        props.setMatrixAt(i, dummy.matrix);
      }
      if (trunks.count) {
        trunks.instanceMatrix.needsUpdate = true;
        pinesA.instanceMatrix.needsUpdate = true;
        pinesB.instanceMatrix.needsUpdate = true;
        broadleaf.instanceMatrix.needsUpdate = true;
      }
      if (props.count) props.instanceMatrix.needsUpdate = true;
      return;
    }
    lastChunk = chunk;

    trunks.count = pinesA.count = pinesB.count = broadleaf.count = 0;
    houses.count = roofs.count = 0;
    towers.count = 0;
    posts.count = bulbs.count = 0;
    props.count = 0;
    barriers.count = 0;
    fencePosts.count = fenceRails.count = 0;
    utilityPoles.count = wires.count = 0;
    monorailBeams.count = monorailPosts.count = 0;
    fairyLights.count = 0;
    cornices.count = 0;
    fairyCursor = 0;
    corniceCursor = 0;
    destructibles.length = 0;
    for (const glow of lampGlows) glow.visible = false;
    for (const puddle of lampPuddles) puddle.visible = false;

    const firstChunk = chunk - 2;
    const lastChunkIndex = chunk + Math.ceil((ROAD.ahead + 60) / CHUNK);
    const spanStart = firstChunk * CHUNK;
    const spanEnd = (lastChunkIndex + 1) * CHUNK;
    let lampIndex = 0;

    const point = new THREE.Vector3();

    const parkCell = 6;
    for (let k = firstChunk; k <= lastChunkIndex; k++) {
      for (const side of [-1, 1]) {
        const mapSeed = Number.isFinite(getSeed()) ? getSeed() : 1;
        const seed = k * 13 + (side > 0 ? 5 : 1) + mapSeed * 1000;
        const sProp = k * CHUNK + 3 + hash(seed) * (CHUNK - 6);
        const parkId = Math.floor(k / parkCell);
        const parkSeed = parkId * 97 + (side > 0 ? 17 : 3) + mapSeed * 131;
        const parkActive = hash(parkSeed + 0.5) < 0.34;
        const parkCenter = (parkId * parkCell + parkCell * 0.5) * CHUNK;
        const parkHalfSpan = parkCell * CHUNK * 0.52;

        if (!parkActive && hash(seed + 2) < 0.24) {
          if (houses.count < HOUSE_POOL) {
            const lateral = side * (22 + hash(seed + 3) * 10);
            roadPoint(sProp, lateral, point);
            if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 8.5)) {
              placeHouse(
                point.x,
                point.z,
                roadYaw(sProp),
                8.5 + hash(seed + 5) * 5.0,
                9.0 + hash(seed + 6) * 5.0,
                7.5 + hash(seed + 7) * 7.5,
              );
            }
          }
        } else if (trunks.count < TREE_POOL) {
          const lateral = side * (13.5 + hash(seed + 8) * 14);
          roadPoint(sProp, lateral, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 4.2)) {
            const nearBump = Math.abs(sProp - bumpS) < 6 && Math.sign(lateral) === Math.sign(bumpLateral || lateral);
            const squash = nearBump ? 1 - wobble * 0.12 : 1;
            placeTree(
              point.x,
              point.z,
              hash(seed + 9) * Math.PI * 2,
              0.9 + hash(seed + 10) * 0.65,
              0.9 + hash(seed + 11) * 0.35 + (squash - 1) * 0.3,
            );
          }
        }

        if (parkActive) {
          const parkT = Math.abs(sProp - parkCenter) / parkHalfSpan;
          const parkDensity = 1 - Math.min(1, parkT);
          const clusterCount = 1 + (hash(parkSeed + 7) > 0.55 ? 1 : 0);
          for (let c = 0; c < clusterCount && trunks.count < TREE_POOL; c++) {
            const clusterS = parkCenter + (hash(parkSeed + c * 19 + 11) - 0.5) * parkCell * CHUNK * 0.7;
            const clusterLat = side * (16 + hash(parkSeed + c * 19 + 13) * 12);
            const treesInCluster = 2 + Math.floor(hash(parkSeed + c * 19 + 17) * 3);
            for (let t = 0; t < treesInCluster && trunks.count < TREE_POOL; t++) {
              const ts = clusterS + (hash(parkSeed + c * 31 + t * 7 + 23) - 0.5) * 10;
              const tl = clusterLat + (hash(parkSeed + c * 31 + t * 7 + 29) - 0.5) * 9;
              if (Math.abs(tl) < ROAD.halfWidth + 4.5) continue;
              roadPoint(ts, tl, point);
              if (isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 4.2)) continue;
              const broadScale = 0.95 + hash(parkSeed + c * 31 + t * 7 + 37) * 0.55;
              placeTree(point.x, point.z, hash(parkSeed + c * 31 + t * 7 + 41) * Math.PI * 2, broadScale, 0.95 + hash(parkSeed + c * 31 + t * 7 + 43) * 0.2);
            }
          }
          if (props.count < PROP_POOL && hash(seed + 121) < 0.28 * parkDensity) {
            const ps = sProp + (hash(seed + 123) - 0.5) * 8;
            const pl = side * (ROAD.halfWidth + 3.4 + hash(seed + 127) * 3.2);
            roadPoint(ps, pl, point);
            if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 3.8)) {
              dummy.position.set(point.x, 0, point.z);
              dummy.rotation.set(0, hash(seed + 131) * Math.PI, 0);
              const sc = 1.1 + hash(seed + 137) * 0.5;
              dummy.scale.set(sc * 1.4, sc * 0.7, sc * 1.4);
              dummy.updateMatrix();
              props.setMatrixAt(props.count, dummy.matrix);
              color.setHex(hash(seed + 139) > 0.5 ? 0x7fb069 : 0xffd166);
              props.setColorAt(props.count, color);
              props.count++;
            }
          }
        } else if (hash(seed + 12) < 0.65 && trunks.count < TREE_POOL) {
          const s2 = k * CHUNK + hash(seed + 13) * CHUNK;
          const lateral = side * (18 + hash(seed + 14) * 20);
          roadPoint(s2, lateral, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 4.4)) {
            placeTree(
              point.x,
              point.z,
              hash(seed + 15) * Math.PI * 2,
              0.8 + hash(seed + 16) * 0.55,
              0.92 + hash(seed + 17) * 0.3,
            );
          }
        }

        // Tall Miami glass-and-steel skyscrapers in the mid-ground skyline
        if (!parkActive && k % 2 === 0 && hash(seed + 23) < 0.45 && towers.count < TOWER_POOL) {
          const sSky = k * CHUNK + hash(seed + 29) * CHUNK;
          const latSky = side * (44 + hash(seed + 31) * 42);
          roadPoint(sSky, latSky, point);
          if (!isTooCloseToTrack(point.x, point.z, ROAD.halfWidth + 16)) {
            placeTower(
              point.x,
              point.z,
              roadYaw(sSky) + (hash(seed + 37) - 0.5) * 0.3,
              14 + hash(seed + 41) * 10,
              14 + hash(seed + 43) * 10,
              44 + hash(seed + 47) * 68,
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
            : ((k / 2) % 2 === 0 ? 0xfff3c4 : 0x4fe3ff);
          placeLamp(point.x, point.z, lampIndex, hue);
          lampIndex++;
        }
      }

      if (barriers.count < BARRIER_POOL && hash(k + 57) < 0.85) {
        const side = hash(k + 63) > 0.5 ? 1 : -1;
        const sB = k * CHUNK + 14;
        const latB = side * (ROAD.halfWidth + 0.35);
        const keyB = `b:${k}:${side}`;
        if (!brokenKeys.has(keyB)) {
          roadPoint(sB, latB, point);
          dummy.position.set(point.x, 0, point.z);
          dummy.rotation.set(0, roadYaw(sB), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          barriers.setMatrixAt(barriers.count, dummy.matrix);
          color.set(0xffffff);
          barriers.setColorAt(barriers.count, color);
          barriers.count++;
          destructibles.push({ key: keyB, s: sB, lateral: latB, palette: [0xff4422, 0xffffff, 0xffd23f, 0x00e5ff] });
        }
      }

      if (props.count < PROP_POOL && hash(k + 91) < 0.45) {
        for (const side of [-1, 1]) {
          if (props.count >= PROP_POOL) break;
          const sP = k * CHUNK + 10 + hash(k * 7 + side) * 8;
          roadPoint(sP, side * (ROAD.halfWidth + 0.9), point);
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

    let fencePostCount = 0;
    let fenceRailCount = 0;
    const fenceStep = 4.6;
    let fenceS = Math.ceil((spanStart + fenceStep) / fenceStep) * fenceStep;
    while (fenceS < spanEnd && fencePostCount + 2 <= FENCE_POOL) {
      if (!branchInfoAt(fenceS)) {
        for (const side of [-1, 1]) {
          roadPoint(fenceS, side * (ROAD.halfWidth + 3.4), point);
          dummy.position.set(point.x, 0, point.z);
          dummy.rotation.set(0, roadYaw(fenceS), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          fencePosts.setMatrixAt(fencePostCount++, dummy.matrix);
          dummy.position.y = 0.58;
          dummy.updateMatrix();
          fenceRails.setMatrixAt(fenceRailCount++, dummy.matrix);
        }
      }
      fenceS += fenceStep;
    }
    fencePosts.count = fencePostCount;
    fenceRails.count = fenceRailCount;

    let utilityCount = 0;
    let wireCount = 0;
    const poleStep = 46;
    let poleS = Math.ceil((spanStart + poleStep) / poleStep) * poleStep;
    while (poleS + poleStep < spanEnd && utilityCount < UTILITY_POOL) {
      if (!branchInfoAt(poleS)) {
        const lat = -(ROAD.halfWidth + 5.2);
        roadPoint(poleS, lat, wireStart);
        dummy.position.set(wireStart.x, 0, wireStart.z);
        dummy.rotation.set(0, roadYaw(poleS), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        utilityPoles.setMatrixAt(utilityCount++, dummy.matrix);
        if (wireCount < UTILITY_POOL) {
          roadPoint(poleS + poleStep, lat, wireEnd);
          const dx = wireEnd.x - wireStart.x;
          const dz = wireEnd.z - wireStart.z;
          const len = Math.hypot(dx, dz);
          if (Number.isFinite(len) && len > 0.1) {
            dummy.position.set((wireStart.x + wireEnd.x) * 0.5, 7.1, (wireStart.z + wireEnd.z) * 0.5);
            dummy.rotation.set(0, Math.atan2(dx, dz), 0);
            dummy.scale.set(1, 1, len);
            dummy.updateMatrix();
            wires.setMatrixAt(wireCount++, dummy.matrix);
          }
        }
      }
      poleS += poleStep;
    }
    utilityPoles.count = utilityCount;
    wires.count = wireCount;

    let beamCount = 0;
    const beamStep = 12.4;
    let beamS = Math.ceil((Math.max(spanStart, MONORAIL_START) + beamStep) / beamStep) * beamStep;
    while (beamS < Math.min(spanEnd, MONORAIL_END) && beamCount < BEAM_POOL) {
      roadPoint(beamS, 24, point);
      dummy.position.set(point.x, 11.2, point.z);
      dummy.rotation.set(0, roadYaw(beamS), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      monorailBeams.setMatrixAt(beamCount++, dummy.matrix);
      beamS += beamStep;
    }
    let beamPostCount = 0;
    const beamPostStep = 49.6;
    let beamPostS = Math.ceil((Math.max(spanStart, MONORAIL_START) + beamPostStep) / beamPostStep) * beamPostStep;
    while (beamPostS < Math.min(spanEnd, MONORAIL_END) && beamPostCount < BEAM_POST_POOL) {
      roadPoint(beamPostS, 24, point);
      dummy.position.set(point.x, 0, point.z);
      dummy.rotation.set(0, roadYaw(beamPostS), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      monorailPosts.setMatrixAt(beamPostCount++, dummy.matrix);
      beamPostS += beamPostStep;
    }
    monorailBeams.count = beamCount;
    monorailPosts.count = beamPostCount;

    cornices.count = mode === 'dusk' ? corniceCursor : 0;
    fairyLights.count = mode === 'dusk' ? fairyCursor : 0;

    for (const mesh of [
      trunks, pinesA, pinesB, broadleaf, houses, roofs, towers, posts, bulbs, props, barriers,
      fairyLights, cornices, fencePosts, fenceRails, utilityPoles, wires, monorailBeams, monorailPosts,
    ]) {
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
  key.castShadow = false;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -36;
  key.shadow.camera.right = 36;
  key.shadow.camera.top = 36;
  key.shadow.camera.bottom = -36;
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 320;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight(0xbfe0ff, 0.7);
  rim.position.set(-70, 50, -90);
  scene.add(hemi, key, rim, key.target);

  let mode = 'day';
  let mapSeed = 1;
  let sky = makeSky(mode);
  let sun = makeSun(mode);
  const duskStars = makeStarsDusk(scene);
  const mountains = makeMountains();
  scene.add(sky, sun, mountains);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshPhysicalMaterial({
      color: 0x466d6b,
      roughness: 0.48,
      metalness: 0.12,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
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
  const shadowLightOffset = new THREE.Vector3(90, 120, 40);
  const shadowDirection = shadowLightOffset.clone().negate().normalize();
  const shadowRight = new THREE.Vector3().crossVectors(shadowDirection, new THREE.Vector3(0, 1, 0)).normalize();
  const shadowUp = new THREE.Vector3().crossVectors(shadowRight, shadowDirection).normalize();
  const shadowUpGround = new THREE.Vector3(shadowUp.x, 0, shadowUp.z);
  const shadowUpGroundLengthSq = shadowUpGround.lengthSq();
  const shadowTexel = 72 / 1024;
  const shadowAnchor = new THREE.Vector3();

  function applyMode(nextMode) {
    mode = nextMode === 'dusk' ? 'dusk' : 'day';
    const day = mode === 'day';
    if (scene.fog) {
      scene.fog.color.set(day ? FOG_DAY : FOG_DUSK);
      scene.fog.near = day ? 120 : 85;
      scene.fog.far = day ? 720 : 560;
    }
    hemi.color.setHex(day ? 0xfff5e4 : 0x7fd8d2);
    hemi.groundColor.setHex(day ? 0x466d6b : 0x153438);
    hemi.intensity = day ? 1.35 : 0.78;
    key.color.setHex(day ? 0xfff4dc : 0xbfe6ff);
    key.intensity = day ? 2.4 : 0.88;
    rim.color.setHex(day ? 0xbfe6ff : 0x00e5ff);
    rim.intensity = day ? 0.85 : 0.75;
    ground.material.color.setHex(day ? 0x466d6b : 0x1b3336);
    key.castShadow = day;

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

    const snappedRight = Math.round(point.dot(shadowRight) / shadowTexel) * shadowTexel;
    const snappedUp = Math.round(point.dot(shadowUp) / shadowTexel) * shadowTexel;
    shadowAnchor.copy(shadowRight).multiplyScalar(snappedRight)
      .addScaledVector(shadowUpGround, snappedUp / shadowUpGroundLengthSq);
    key.position.copy(shadowAnchor).add(shadowLightOffset);
    key.target.position.copy(shadowAnchor);
    key.target.updateMatrixWorld();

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

  return { update, reset, setMode: applyMode, setMap, hit: scenery.hit, get mode() { return mode; }, get mapSeed() { return mapSeed; }, get sunPosition() { return sun.position; } };
}
