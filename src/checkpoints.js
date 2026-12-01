import * as THREE from 'three';
import { CIRCUIT_LENGTH, ROAD, roadPoint, roadYaw } from './road.js';
import { CHECKPOINT_COLORS, COLORS } from './palette.js';

export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75];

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

    group.add(gate);
    return {
      index,
      frac,
      s: frac * CIRCUIT_LENGTH,
      gate,
      gateMat,
      roadLineMat,
      passed: false,
      flash: 0,
    };
  });

  const pt = new THREE.Vector3();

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

  function update(dt, playerS = 0) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const s = Number.isFinite(playerS) ? playerS : 0;
    const lapS = ((s % CIRCUIT_LENGTH) + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;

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
    }
  }

  placeAll();

  return { group, gates, update, reset, setMap };
}
