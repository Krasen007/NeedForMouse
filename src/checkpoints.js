import * as THREE from 'three';
import { CIRCUIT_LENGTH, ROAD, roadPoint, roadYaw } from './road.js';
import { CHECKPOINT_COLORS, COLORS } from './palette.js';

export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75];
const BEACON_NEAR = 60;
const BEACON_FAR = 140;

function makeCheckerTexture() {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cols = 16;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? CHECKPOINT_COLORS.checkerLight : CHECKPOINT_COLORS.checkerDark;
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStartFinishBannerTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = CHECKPOINT_COLORS.bannerBackground;
  ctx.fillRect(0, 0, w, h);

  // Checkered borders
  const sq = 16;
  for (let x = 0; x < w; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? COLORS.white : CHECKPOINT_COLORS.bannerCheckerDark;
    ctx.fillRect(x, 0, sq, 14);
    ctx.fillRect(x, h - 14, sq, 14);
  }

  ctx.fillStyle = CHECKPOINT_COLORS.bannerText;
  ctx.font = 'italic 900 44px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START  /  FINISH', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckpoints(scene, { onCheckpoint } = {}) {
  const group = new THREE.Group();
  scene.add(group);

  const span = ROAD.halfWidth * 2;
  const checkerTex = makeCheckerTexture();
  const bannerTex = makeStartFinishBannerTexture();

  const startFinish = new THREE.Group();
  const stripMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    color: COLORS.white,
    roughness: 0.4,
    metalness: 0.1,
  });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(span, 3.0), stripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.026;
  startFinish.add(strip);

  const pillarMat = new THREE.MeshStandardMaterial({ color: CHECKPOINT_COLORS.pillar, roughness: 0.45, metalness: 0.7 });
  const neonMat = new THREE.MeshBasicMaterial({ color: CHECKPOINT_COLORS.neon, toneMapped: false });
  for (const side of [-1, 1]) {
    const px = side * (ROAD.halfWidth + 0.65);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.4, 0.65), pillarMat);
    pillar.position.set(px, 3.2, 0);
    startFinish.add(pillar);

    const glowBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.6, 0.7), neonMat);
    glowBar.position.set(px - side * 0.25, 3.0, 0);
    startFinish.add(glowBar);
  }

  const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 1.35, 0.55), bannerMat);
  banner.position.set(0, 6.1, 0);
  startFinish.add(banner);
  group.add(startFinish);

  const ribbonGeometries = [];
  const gates = CHECKPOINT_FRACTIONS.map((frac, index) => {
    const gate = new THREE.Group();
    const gateMat = new THREE.MeshBasicMaterial({
      color: CHECKPOINT_COLORS.neon,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });
    const roadLineMat = new THREE.MeshBasicMaterial({
      color: CHECKPOINT_COLORS.neon,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
    });

    const roadBar = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.85), roadLineMat);
    roadBar.rotation.x = -Math.PI / 2;
    roadBar.position.y = 0.025;
    gate.add(roadBar);

    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 5.2, 10), gateMat);
      pylon.position.set(side * (ROAD.halfWidth - 0.1), 2.6, 0);
      gate.add(pylon);
    }

    const arch = new THREE.Mesh(new THREE.BoxGeometry(span, 0.32, 0.32), gateMat);
    arch.position.set(0, 5.15, 0);
    gate.add(arch);

    const ribbonMat = new THREE.MeshBasicMaterial({
      color: CHECKPOINT_COLORS.neon,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ribbonGeo = new THREE.PlaneGeometry(0.42, 5.4);
    ribbonGeometries.push(ribbonGeo);
    for (const side of [-1, 1]) {
      const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbon.position.set(side * (ROAD.halfWidth - 0.35), 2.9, 0);
      ribbon.rotation.y = side * 0.16;
      gate.add(ribbon);
    }

    group.add(gate);
    return {
      index,
      frac,
      s: frac * CIRCUIT_LENGTH,
      gate,
      gateMat,
      roadLineMat,
      ribbonMat,
      passed: false,
      flash: 0,
    };
  });

  let beacon = null;
  let beaconCtx = null;
  let beaconTexture = null;
  let beaconDir = 0;
  let beaconMeters = 0;
  let disposed = false;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      sprite.scale.set(5.4, 2.7, 1);
      sprite.visible = false;
      group.add(sprite);
      beacon = sprite;
      beaconCtx = ctx;
      beaconTexture = tex;
    }
  }

  function drawBeacon(dir, meters) {
    if (!beaconCtx || !beaconTexture) return;
    const w = 256;
    const h = 128;
    beaconCtx.clearRect(0, 0, w, h);
    beaconCtx.fillStyle = 'rgba(4, 20, 28, 0.8)';
    beaconCtx.fillRect(6, 10, w - 12, h - 20);
    beaconCtx.strokeStyle = 'rgba(0, 229, 255, 0.9)';
    beaconCtx.lineWidth = 4;
    beaconCtx.strokeRect(6, 10, w - 12, h - 20);
    beaconCtx.strokeStyle = '#ffe36b';
    beaconCtx.lineWidth = 10;
    beaconCtx.lineJoin = 'round';
    const tipX = 128 + dir * 26;
    const baseX = 128 - dir * 14;
    beaconCtx.beginPath();
    beaconCtx.moveTo(baseX, 30);
    beaconCtx.lineTo(tipX, 56);
    beaconCtx.lineTo(baseX, 82);
    beaconCtx.stroke();
    beaconCtx.fillStyle = '#eaffff';
    beaconCtx.font = 'bold 34px "Segoe UI", sans-serif';
    beaconCtx.textAlign = 'center';
    beaconCtx.textBaseline = 'middle';
    beaconCtx.fillText(`${meters} m`, 128, 103);
    beaconTexture.needsUpdate = true;
  }

  const pt = new THREE.Vector3();
  let clock = 0;

  function placeAll() {
    roadPoint(0, 0, pt);
    startFinish.position.set(pt.x, 0, pt.z);
    startFinish.rotation.y = roadYaw(0);

    for (const g of gates) {
      g.s = g.frac * CIRCUIT_LENGTH;
      roadPoint(g.s, 0, pt);
      g.gate.position.set(pt.x, 0, pt.z);
      g.gate.rotation.y = roadYaw(g.s);
    }
  }

  function reset() {
    for (const g of gates) {
      g.passed = false;
      g.flash = 0;
      g.gateMat.color.set(CHECKPOINT_COLORS.neon);
      g.roadLineMat.color.set(CHECKPOINT_COLORS.neon);
    }
    placeAll();
  }

  function setMap() {
    reset();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(group);
    beaconTexture?.dispose();
    beacon?.material.dispose();
    for (const geometry of ribbonGeometries) geometry.dispose();
  }

  function update(dt, playerS = 0) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const s = Number.isFinite(playerS) ? playerS : 0;
    const lapS = ((s % CIRCUIT_LENGTH) + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
    clock += safeDt;

    // Reset passed flags when starting a new lap
    if (lapS < 20) {
      for (const g of gates) g.passed = false;
    }

    for (const g of gates) {
      if (!g.passed && lapS >= g.s && lapS - g.s < 25) {
        g.passed = true;
        g.flash = 1;
        onCheckpoint?.(g.index);
      }
      if (g.flash > 0) {
        g.flash = Math.max(0, g.flash - safeDt * 1.8);
        const color = g.flash > 0.15 ? CHECKPOINT_COLORS.flash : CHECKPOINT_COLORS.neon;
        g.gateMat.color.set(color);
        g.roadLineMat.color.set(color);
      } else {
        const color = g.passed ? CHECKPOINT_COLORS.passed : CHECKPOINT_COLORS.neon;
        g.gateMat.color.set(color);
        g.roadLineMat.color.set(color);
      }
      g.ribbonMat.opacity = 0.22 + 0.10 * Math.sin(clock * 2.4 + g.index * 1.7);
    }

    if (beacon) {
      let bend = null;
      let prevYaw = roadYaw(lapS + BEACON_NEAR - 10);
      for (let d = BEACON_NEAR; d <= BEACON_FAR; d += 10) {
        const yawNow = roadYaw(lapS + d);
        let delta = yawNow - prevYaw;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        if (!bend && Math.abs(delta) > 0.12) bend = { d, dir: delta >= 0 ? 1 : -1 };
        prevYaw = yawNow;
      }
      if (bend) {
        const rounded = Math.max(5, Math.round(bend.d / 5) * 5);
        if (rounded !== beaconMeters || bend.dir !== beaconDir) {
          beaconMeters = rounded;
          beaconDir = bend.dir;
          drawBeacon(bend.dir, rounded);
        }
        roadPoint(lapS + bend.d, 0, pt);
        beacon.position.set(pt.x, 3.6, pt.z);
        beacon.visible = true;
      } else {
        beacon.visible = false;
        beaconMeters = 0;
        beaconDir = 0;
      }
    }
  }

  placeAll();

  return {
    group,
    gates,
    update,
    reset,
    setMap,
    dispose,
    get beacon() {
      return beacon;
    },
    get nextTurn() {
      return { visible: !!beacon && beacon.visible, distance: beaconMeters, direction: beaconDir };
    },
  };
}
