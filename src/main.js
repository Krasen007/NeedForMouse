import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ROAD, roadPoint, roadYaw, createRoad, CIRCUIT_LENGTH, makeMapConfig, setActiveMapConfig, extraDriveHalfAt, isOnShortcut } from './road.js';
import { createCar, CAR, CAR_PAINTS, CAR_HATS, CAR_VARIANTS } from './car.js';
import { createWorld } from './world.js';
import { createStars } from './stars.js';
import { createAudio } from './audio.js';
import { createTraffic } from './traffic.js';
import { createRacers } from './racers.js';
import { createCheckpoints } from './checkpoints.js';
import { createNfsHud } from './hud.js';
import { createRace, advanceRace, restartRace as restartRaceFromModule, RACE_SECONDS, TARGET_LAPS } from './race.js';
import {
  COUNTDOWN_SECONDS, createCountdown, armCountdown, resetCountdown,
  advanceCountdown, isCountdownBlocking, countdownLabel,
} from './countdown.js';
import { createCameraRig, updateCameraRig, applyCamera, FOV, CAM_BACK, CAM_HEIGHT, LOOK_AHEAD } from './camera.js';
import { createInput } from './input.js';
import { createFreshMapSeed } from './map-seed.js';
import { createSparkleTrail, createConfetti, createSpeedLines, createRain, createTireSpray } from './fx.js';
import { glowTexture } from './glow.js';
import {
  FIXED_DT, MAX_DT, MAX_SUBSTEPS, SPEED_BASE,
  createSimState, stepSim, createStepper, clampDt, snapshot, lerpPose, clamp, resolveCarBump, resolveCarPairBump,
} from './sim.js';

function requireElement(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required UI element #${id}`);
  return element;
}

const canvas = requireElement('game');
const countEl = requireElement('count');
const scoreEl = requireElement('score');
const muteBtn = requireElement('mute');
const cursorEl = requireElement('cursor');
const startEl = requireElement('start');
const endEl = requireElement('end');
const restartBtn = requireElement('restart');
const goBtn = requireElement('go');
const fullscreenBtn = requireElement('fullscreen');
const lockBtn = requireElement('lock');
const totalEl = requireElement('total');
const modeSunBtn = requireElement('mode-sun');
const modeMoonBtn = requireElement('mode-moon');
const paintBtn = requireElement('paint-btn');
const hatBtn = requireElement('hat-btn');
const hornBtn = requireElement('horn-btn');
const paintPickerEl = requireElement('paint-picker');
const customPickerEl = requireElement('custom-picker');
const lapNumEl = requireElement('lap-num');
const countdownEl = requireElement('race-countdown');
const countdownValueEl = requireElement('race-countdown-value');
const stageMenuEl = requireElement('stage-menu');
const stageTitleEl = requireElement('stage-title');
const garageSwatchesEl = requireElement('garage-swatches');
const garageVariantsEl = requireElement('garage-variants');
const garageCustomEl = requireElement('garage-custom');
const nextMapBtn = requireElement('next-map-btn');
const nextMapLabel = requireElement('next-map-label');
const exitBtn = requireElement('exit-btn');
const thankYouEl = requireElement('thank-you');
const homeBtn = requireElement('home-btn');
const playAgainBtn = requireElement('play-again-btn');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth || 1, window.innerHeight || 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, aspect(), 0.1, 1600);
scene.add(camera);

const flareGroup = new THREE.Group();
camera.add(flareGroup);
const flareSprites = [];
for (const def of [
  { size: 0.34, color: 0xfff3c4, opacity: 0.32, t: 1 },
  { size: 0.16, color: 0x9fe8ff, opacity: 0.24, t: 0.62 },
  { size: 0.24, color: 0xffb36b, opacity: 0.18, t: 0.12 },
  { size: 0.10, color: 0xffffff, opacity: 0.30, t: -0.55 },
]) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: def.color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.scale.setScalar(def.size);
  sprite.renderOrder = 950;
  flareGroup.add(sprite);
  flareSprites.push({ sprite, def });
}
flareGroup.visible = false;
const sunNdc = new THREE.Vector3();

function updateSunFlare() {
  const visible = mode === 'day' && state.started && !state.waitingNextMap;
  flareGroup.visible = visible;
  if (!visible) return;
  const sunPos = world.sunPosition;
  if (!sunPos) return;
  sunNdc.copy(sunPos).project(camera);
  const behind = sunNdc.z > 1;
  const edge = Math.max(Math.abs(sunNdc.x), Math.abs(sunNdc.y));
  const strength = behind ? 0 : clamp(1 - Math.max(0, edge - 0.85) / 0.5, 0, 1);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const aspectNow = aspect();
  for (const item of flareSprites) {
    const t = item.def.t;
    item.sprite.position.set(sunNdc.x * t * tanHalf * aspectNow, sunNdc.y * t * tanHalf, -1);
    item.sprite.material.opacity = item.def.opacity * strength;
  }
}

// Procedural coastal sky + sun + city reflection map for clearcoat paint & wet asphalt.
// Day: bright turquoise/golden coast. Dusk: deep teal-navy with neon cyan/magenta/amber
// city horizon bands so wet paint and asphalt mirror the Palm City glow.
function buildCoastalEnvMap(mode = 'day') {
  try {
    const dusk = mode === 'dusk';
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(40, 28, 18);
    const pos = domeGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cTop = new THREE.Color(dusk ? '#050a14' : '#1a88e5');
    const cMid = new THREE.Color(dusk ? '#0a1d28' : '#8be0fc');
    const cHor = new THREE.Color(dusk ? '#143642' : '#fff2cc');
    const cGnd = new THREE.Color(dusk ? '#070d1a' : '#2d3e48');
    const neonCyan = new THREE.Color('#00e5ff');
    const neonMagenta = new THREE.Color('#ff2f7e');
    const neonAmber = new THREE.Color('#ffb36b');
    const cTmp = new THREE.Color();
    const cBand = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 40;
      if (y >= 0) {
        cTmp.copy(cHor).lerp(cMid, Math.min(1, y * 2.5)).lerp(cTop, Math.max(0, (y - 0.2) * 1.25));
        if (dusk) {
          const angle = Math.atan2(pos.getZ(i), pos.getX(i));
          const band = Math.max(0, 1 - Math.abs(y - 0.045) * 11);
          const mix = 0.5 + 0.5 * Math.sin(angle * 2 + 0.6);
          cBand.copy(neonCyan).lerp(neonMagenta, mix).lerp(neonAmber, Math.max(0, Math.sin(angle * 3 + 1.1)) * 0.5);
          cTmp.lerp(cBand, band * 0.6);
        }
      } else {
        cTmp.copy(cHor).lerp(cGnd, Math.min(1, -y * 3));
      }
      cols[i * 3] = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(2.2 + (i % 3) * 1.1, 1.1 + (i % 4) * 0.65, 0.4),
        new THREE.MeshBasicMaterial({
          color: dusk
            ? [0x00e5ff, 0xff2f7e, 0xffb36b, 0xb07bff][i % 4]
            : [0x9fe8ff, 0xfff2cc, 0xffffff][i % 3],
        }),
      );
      bar.position.set(Math.cos(a) * 29, 0.8 + (i % 3) * 0.7, Math.sin(a) * 29);
      bar.lookAt(0, bar.position.y, 0);
      envScene.add(bar);
    }

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(dusk ? 2.4 : 3.2, 12, 8),
      new THREE.MeshBasicMaterial({ color: dusk ? 0xd8e4ff : 0xfff8e0 }),
    );
    orb.position.set(14, dusk ? 13 : 10, -28);
    envScene.add(orb);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  } catch (error) {
    console.warn('PMREM env map failed', error);
    return null;
  }
}
const envMaps = {
  day: buildCoastalEnvMap('day'),
  dusk: buildCoastalEnvMap('dusk'),
};
if (envMaps.day) scene.environment = envMaps.day;

const MODE_EXPOSURE = { day: 1.18, dusk: 1.04 };
const MODE_BLOOM = {
  day: { strength: 0.22, radius: 0.32, threshold: 0.92 },
  dusk: { strength: 0.42, radius: 0.44, threshold: 0.66 },
};

let composer = null;
let bloomPass = null;
try {
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor((window.innerWidth || 1) * pr));
  const h = Math.max(1, Math.floor((window.innerHeight || 1) * pr));
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth || 1, window.innerHeight || 1),
    0.22,
    0.32,
    0.92,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch (error) {
  console.warn('Bloom composer failed', error);
  composer = null;
}

function aspect() {
  const w = window.innerWidth || 1;
  const h = window.innerHeight || 1;
  const a = w / h;
  if (!Number.isFinite(a) || a <= 0) return 1;
  return clamp(a, 0.25, 4); // narrow/wide guard
}

const road = createRoad(scene);
const world = createWorld(scene);
let car = createCar(scene, { detail: 'player' });
const audio = createAudio();
const TURBO_SPEED_KMH = 350;
const TURBO_SPEED = TURBO_SPEED_KMH / 3.6;

/* ---------------- garage: multiple cars side by side ---------------- */
let garageCars = [];      // { car, variant, paint, baseX }
let selectedGarageCar = 0;

function createGarageCars() {
  // Clean up any previous garage cars
  for (const gc of garageCars) {
    if (gc.car !== car && gc.car?.group) scene.remove(gc.car.group);
  }
  garageCars = [];
  if (!CAR_VARIANTS || CAR_VARIANTS.length === 0) return;

  const spacing = 6.5;
  const startX = -spacing * (CAR_VARIANTS.length - 1) / 2;
  selectedGarageCar = clamp(variantIndex, 0, CAR_VARIANTS.length - 1);
  showcaseFocusActive = false;
  showcaseCameraDistance = 0;

  CAR_VARIANTS.forEach((variant, idx) => {
    const paint = CAR_PAINTS[(idx + paintIndex - selectedGarageCar + CAR_PAINTS.length) % CAR_PAINTS.length];
    const previewCar = idx === selectedGarageCar
      ? car
      : createCar(scene, { detail: 'player', paint, variant });
    previewCar.setPaint(paint);
    previewCar.setHat(CAR_HATS[hatIndex]);
    previewCar.setMode(mode);
    previewCar.group.visible = true;
    garageCars.push({
      car: previewCar,
      variant,
      paint,
      baseX: -(startX + idx * spacing),
    });
  });
  selectedGarageCar = clamp(selectedGarageCar, 0, garageCars.length - 1);
  syncVariantActive();
  syncSwatchActive();
}

function selectGarageCar(variant) {
  const index = garageCars.findIndex((preview) => preview.variant === variant);
  if (index < 0) throw new Error(`Garage preview for ${variant} is unavailable`);
  selectedGarageCar = index;
  showcaseAngle = 0;
  showcaseFocusActive = true;
  const gc = garageCars[selectedGarageCar];
  variantIndex = CAR_VARIANTS.indexOf(gc.variant);
  paintIndex = Math.max(0, CAR_PAINTS.indexOf(gc.paint));
  syncVariantActive();
  syncSwatchActive();
}

function setSelectedGarageCarPaint(paintHex) {
  paintIndex = CAR_PAINTS.indexOf(paintHex);
  if (paintIndex < 0) paintIndex = 0;
  const selected = garageCars[selectedGarageCar];
  if (!selected) throw new Error('Selected garage car is unavailable');
  selected.car.setPaint(paintHex);
  selected.paint = paintHex;
  syncSwatchActive();
}

const state = {
  s: 0,
  speed: SPEED_BASE,
  offset: 0,
  steer: 0,
  score: 0,
  started: false,
  time: 0,
  phase: 'running',
  mapSeed: createFreshMapSeed(),
  laps: 0,
  totalLaps: 0,
  unlockPaint: false,
  unlockCustomize: false,
  waitingNextMap: false,
  turbo: false,
};

const countdown = createCountdown();
let lastCountdownLabel = '';

/* ---------------- stars + sparkle streak ---------------- */

let combo = 0;
let comboTimer = 0;
const COMBO_WINDOW = 2.5;

const sparkleTrail = createSparkleTrail(scene, { count: 28 });
const confetti = createConfetti(scene, { count: 160 });
const speedLines = createSpeedLines(scene, { count: 48 });
const rain = createRain(scene, { count: 240 });
const tireSpray = createTireSpray(scene, { count: 40 });

let mode = 'day';
let initialModeOffset = 0;
let paintIndex = 0;
let variantIndex = 0;
let hatIndex = 0;
const hornKinds = ['toot', 'boing', 'bell'];
let hornIndex = 0;
car.setPaint(CAR_PAINTS[paintIndex]);
car.setHat(CAR_HATS[hatIndex]);

function applyMode(next) {
  mode = next === 'dusk' ? 'dusk' : 'day';
  world.setMode?.(mode);
  road.setMode?.(mode);
  car.setMode?.(mode);
  rain.setEnabled(mode === 'dusk');
  const env = envMaps[mode];
  if (env) scene.environment = env;
  renderer.toneMappingExposure = MODE_EXPOSURE[mode] ?? MODE_EXPOSURE.day;
  if (bloomPass) {
    const bloom = MODE_BLOOM[mode] ?? MODE_BLOOM.day;
    bloomPass.strength = bloom.strength;
    bloomPass.radius = bloom.radius;
    bloomPass.threshold = bloom.threshold;
  }
  document.body.classList.toggle('dusk', mode === 'dusk');
  modeSunBtn.classList.toggle('active', mode === 'day');
  modeMoonBtn.classList.toggle('active', mode === 'dusk');
}

const stars = createStars(scene, {
  onCollect() {
    state.score += 1;
    countEl.textContent = String(state.score);
    scoreEl.classList.remove('pop');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('pop');
    window.setTimeout(() => scoreEl.classList.remove('pop'), 180);
    combo += 1;
    comboTimer = COMBO_WINDOW;
    // Sparkle Streak: bigger burst + rainbow trail; visual only; no scoring change; no penalty
    stars.setBurstScale(1 + Math.min(combo, 8) * 0.15);
    audio.chime();
  },
});

const traffic = createTraffic(scene, {
  onPass() {
    audio.whoosh();
    audio.sparkle();
  },
});

const racers = createRacers(scene);
const checkpoints = createCheckpoints(scene, {
  onCheckpoint() {
    audio.sparkle();
  },
});
const nfsHud = createNfsHud();
let odometerMeters = 0;
let lastOdoDistance = 0;

/* ---------------- input ---------------- */

const input = createInput();

function warnImmersive(error) {
  console.warn('Immersive mode failed', error);
}

function syncFullscreenButton() {
  const active = document.fullscreenElement === document.documentElement;
  document.body.classList.toggle('is-fullscreen', active);
  fullscreenBtn.classList.toggle('active', active);
  fullscreenBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Go fullscreen');
  fullscreenBtn.setAttribute('title', active ? 'Exit fullscreen (F)' : 'Fullscreen (F)');
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    try {
      document.exitFullscreen?.()?.catch?.(warnImmersive);
    } catch (error) {
      warnImmersive(error);
    }
    return;
  }
  const target = document.documentElement;
  if (!target.requestFullscreen) return;
  try {
    target.requestFullscreen({ navigationUI: 'hide' })?.catch?.(warnImmersive);
  } catch (error) {
    warnImmersive(error);
  }
}

function syncMouseLock(locked) {
  input.setPointerLocked(locked);
  document.body.classList.toggle('mouse-locked', locked);
  lockBtn.classList.toggle('active', locked);
  lockBtn.setAttribute('aria-label', locked ? 'Release mouse' : 'Lock mouse');
  lockBtn.setAttribute('title', locked ? 'Release mouse (Esc)' : 'Mouse lock (L)');
}

function toggleMouseLock() {
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock?.();
    return;
  }
  if (!canvas.requestPointerLock) return;
  try {
    canvas.requestPointerLock()?.catch?.(warnImmersive);
  } catch (error) {
    warnImmersive(error);
  }
}

function releaseImmersive() {
  if (document.pointerLockElement) document.exitPointerLock?.();
  if (document.fullscreenElement) {
    try {
      document.exitFullscreen?.()?.catch?.(warnImmersive);
    } catch (error) {
      warnImmersive(error);
    }
  }
}

function moveCursor(event) {
  cursorEl.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
}

function readPointer(event) {
  if (document.pointerLockElement === canvas) {
    input.moveLocked(event.movementX || 0, window.innerWidth || 0);
    return;
  }
  const width = window.innerWidth || 0;
  input.setPointer(event.clientX, width, event.pointerType || 'mouse');
  document.body.classList.add('has-pointer');
  document.body.classList.toggle('touching', event.pointerType === 'touch');
  moveCursor(event);
}

window.addEventListener('pointermove', readPointer, { passive: true });
window.addEventListener('pointerdown', (event) => {
  readPointer(event);
  input.pointerEnter();
}, { passive: true });
window.addEventListener('pointerup', () => { /* hold-last; no reset */ }, { passive: true });
window.addEventListener('pointercancel', () => { input.pointerCancel(); document.body.classList.remove('touching'); }, { passive: true });
window.addEventListener('pointerleave', () => { input.pointerLeave(); document.body.classList.remove('has-pointer'); document.body.classList.remove('touching'); }, { passive: true });
window.addEventListener('pointerenter', () => { input.pointerEnter(); }, { passive: true });

if (!document.documentElement.requestFullscreen) fullscreenBtn.classList.add('hidden');
if (!canvas.requestPointerLock) lockBtn.classList.add('hidden');

fullscreenBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  toggleFullscreen();
});
lockBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  toggleMouseLock();
});
document.addEventListener('fullscreenchange', syncFullscreenButton);
document.addEventListener('pointerlockchange', () => syncMouseLock(document.pointerLockElement === canvas));
document.addEventListener('pointerlockerror', () => warnImmersive(new Error('Pointer lock rejected')));
syncFullscreenButton();
syncMouseLock(false);

goBtn.addEventListener('click', (event) => { event.stopPropagation(); startGame(); });
function updateHudLocks() {
  const inRaceHud = state.started && !state.waitingNextMap;
  const paintLocked = !state.unlockPaint || inRaceHud;
  const customLocked = !state.unlockCustomize || inRaceHud;
  paintBtn.disabled = paintLocked;
  paintBtn.classList.toggle('locked', paintLocked);
  paintBtn.classList.toggle('hidden', inRaceHud);
  paintBtn.setAttribute('aria-hidden', paintLocked ? 'true' : 'false');
  hatBtn.disabled = customLocked;
  hatBtn.classList.toggle('locked', customLocked);
  hatBtn.classList.toggle('hidden', inRaceHud);
  hatBtn.setAttribute('aria-hidden', customLocked ? 'true' : 'false');
  hornBtn.disabled = customLocked;
  hornBtn.classList.toggle('locked', customLocked);
  hornBtn.classList.toggle('hidden', inRaceHud);
  hornBtn.setAttribute('aria-hidden', customLocked ? 'true' : 'false');
  if (paintLocked) paintPickerEl.classList.add('hidden');
  if (customLocked) customPickerEl.classList.add('hidden');
}

function syncSwatchActive() {
  paintPickerEl.querySelectorAll('.swatch-btn').forEach((el, i) => el.classList.toggle('active', i === paintIndex));
  garageSwatchesEl.querySelectorAll('.swatch-btn').forEach((el, i) => el.classList.toggle('active', i === paintIndex));
}

function syncHatActive() {
  customPickerEl.querySelectorAll('.custom-chip').forEach((el, i) => {
    if (i < CAR_HATS.length) el.classList.toggle('active', i === hatIndex);
  });
  garageCustomEl.querySelectorAll('.custom-chip').forEach((el, i) => {
    if (i < CAR_HATS.length) el.classList.toggle('active', i === hatIndex);
  });
}

function buildOptionButtons(container, values, {
  className,
  activeIndex,
  labelFor,
  contentFor,
  styleFor,
  isLocked,
  onSelect,
}) {
  container.innerHTML = '';
  values.forEach((value, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `${className}${index === activeIndex ? ' active' : ''}`;
    btn.setAttribute('aria-label', labelFor(value, index));
    if (contentFor) btn.innerHTML = contentFor(value, index);
    if (styleFor) styleFor(btn, value, index);
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (isLocked()) return;
      onSelect(value, index);
    });
    container.appendChild(btn);
  });
}

function populateSwatches(container, requireUnlock = true) {
  buildOptionButtons(container, CAR_PAINTS, {
    className: 'swatch-btn',
    activeIndex: paintIndex,
    labelFor: (_paint, index) => `Color ${index + 1}`,
    styleFor: (btn, paint) => {
      btn.style.background = '#' + paint.toString(16).padStart(6, '0');
    },
    isLocked: () => requireUnlock && !state.unlockPaint,
    onSelect: (paint, index) => {
      paintIndex = index;
      if (garageCars.length) setSelectedGarageCarPaint(paint);
      else car.setPaint(paint);
      audio.sparkle();
      syncSwatchActive();
    },
  });
}

function populateCustom(container, requireUnlock = true) {
  const hatIcons = {
    none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="var(--ink)" stroke-width="2.5"/><path d="M7 17L17 7" stroke="var(--ink)" stroke-width="2.5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.4 6 .9-4.3 4.2 1 6-5.3-2.8L6.7 19.5l1-6L3.4 9.3l6-.9z" fill="var(--sticker-gold)"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 7a4 4 0 0 1 7 3.5C19 15.6 12 20 12 20z" fill="var(--hat-heart)"/></svg>',
    flower: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3" fill="var(--hat-flower)"/><circle cx="17" cy="11" r="3" fill="var(--hat-flower)"/><circle cx="15" cy="16" r="3" fill="var(--hat-flower)"/><circle cx="9" cy="16" r="3" fill="var(--hat-flower)"/><circle cx="7" cy="11" r="3" fill="var(--hat-flower)"/><circle cx="12" cy="12" r="2.8" fill="var(--sticker-gold)"/></svg>',
  };
  buildOptionButtons(container, CAR_HATS, {
    className: 'custom-chip',
    activeIndex: hatIndex,
    labelFor: (hat) => `Hat ${hat}`,
    contentFor: (hat) => hatIcons[hat] || '',
    isLocked: () => requireUnlock && !state.unlockCustomize,
    onSelect: (hat, index) => {
      hatIndex = index;
      car.setHat(hat);
      for (const gc of garageCars) gc.car.setHat(hat);
      audio.sparkle();
      syncHatActive();
    },
  });
}

function populateVariants(container, requireUnlock = true) {
  const icons = {
    coupe: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="6" cy="18" r="2" fill="var(--ink)"/><circle cx="18" cy="18" r="2" fill="var(--ink)"/><path d="M2 6h20v6H2z" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>',
    hatch: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="14" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="6" cy="18" r="2" fill="var(--ink)"/><circle cx="18" cy="18" r="2" fill="var(--ink)"/><path d="M2 4h20l-2 8H4z" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>',
    muscle: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="10" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="6" cy="18" r="2" fill="var(--ink)"/><circle cx="18" cy="18" r="2" fill="var(--ink)"/><path d="M4 12h16" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/><path d="M2 18h20" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/></svg>',
    pickup: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="12" height="10" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><rect x="14" y="12" width="8" height="4" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="6" cy="18" r="2" fill="var(--ink)"/><circle cx="18" cy="18" r="2" fill="var(--ink)"/></svg>',
  };
  buildOptionButtons(container, CAR_VARIANTS, {
    className: 'variant-btn',
    activeIndex: variantIndex,
    labelFor: (variant) => `Model ${variant}`,
    contentFor: (variant) => icons[variant] || '',
    isLocked: () => requireUnlock && !state.unlockPaint,
    onSelect: (variant) => {
      if (garageCars.length) {
        selectGarageCar(variant);
      } else {
        variantIndex = CAR_VARIANTS.indexOf(variant);
        scene.remove(car.group);
        car = createCar(scene, { detail: 'player', paint: CAR_PAINTS[paintIndex], variant });
        car.setHat(CAR_HATS[hatIndex]);
        car.setMode(mode);
      }
      audio.sparkle();
      syncVariantActive();
      syncSwatchActive();
    },
  });
}

function syncVariantActive() {
  const selectedVariant = CAR_VARIANTS[variantIndex];
  garageVariantsEl.querySelectorAll('.variant-btn').forEach((el, i) => {
    el.classList.toggle('active', CAR_VARIANTS[i] === selectedVariant);
  });
}

function buildPickers() {
  populateSwatches(paintPickerEl, true);
  populateCustom(customPickerEl, true);
  populateSwatches(garageSwatchesEl, false);
  populateVariants(garageVariantsEl, false);
  populateCustom(garageCustomEl, false);
}
buildPickers();

let showcaseSceneState = null;

function hideShowcaseObjects() {
  const { hiddenObjects, retainedCars } = showcaseSceneState;
  for (const object of scene.children) {
    if (object.isLight || retainedCars.has(object)) continue;
    if (!hiddenObjects.has(object)) hiddenObjects.set(object, object.visible);
    object.visible = false;
  }
}

function setShowcaseScene(active) {
  if (active) {
    if (!showcaseSceneState) {
      showcaseSceneState = {
        hiddenObjects: new Map(),
        retainedCars: new Set([car.group, ...garageCars.map(({ car: previewCar }) => previewCar.group)]),
        background: scene.background,
        fog: scene.fog,
      };
      scene.background = new THREE.Color(mode === 'dusk' ? '#140f2d' : '#8be0fc');
      scene.fog = null;
    }
    hideShowcaseObjects();
    return;
  }
  if (!showcaseSceneState) return;
  const sceneObjects = new Set(scene.children);
  for (const [object, visible] of showcaseSceneState.hiddenObjects) {
    if (sceneObjects.has(object)) object.visible = visible;
  }
  scene.background = showcaseSceneState.background;
  scene.fog = showcaseSceneState.fog;
  showcaseSceneState = null;
  applyMode(mode);
  world.update(curr.s || 0, curr.time || 0);
}

let showcaseAngle = 0;
let showcaseCameraX = 0;
let showcaseCameraDistance = 0;
let showcaseFocusActive = false;

function continueFromStageMenu() {
  if (!state.waitingNextMap) return;
  setShowcaseScene(false);
  state.waitingNextMap = false;
  stageMenuEl.classList.add('hidden');
  stageMenuEl.classList.remove('garage-mode');
  // Clean up garage cars; main car will be recreated on next race start if needed
  for (const gc of garageCars) {
    if (gc.car && gc.car.group) scene.remove(gc.car.group);
  }
  garageCars = [];
  selectedGarageCar = 0;
  // Recreate main car with the selected garage variant/paint so the next race uses it
  scene.remove(car.group);
  car = createCar(scene, { detail: 'player', paint: CAR_PAINTS[paintIndex], variant: CAR_VARIANTS[variantIndex] });
  car.setHat(CAR_HATS[hatIndex]);
  car.setMode(mode);
  const autoMode = (Math.floor(state.totalLaps / 2) + initialModeOffset) % 2 === 0 ? 'day' : 'dusk';
  applyMode(autoMode);
  lapNumEl.textContent = String(state.totalLaps + 1);
  restartRace({ nextMap: true, keepPlaying: true });
  audio.setSeed?.(state.mapSeed + state.totalLaps * 7);
}

nextMapBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  continueFromStageMenu();
});

function exitGame() {
  setShowcaseScene(false);
  state.mapSeed = createFreshMapSeed();
  state.started = false;
  state.waitingNextMap = false;
  state.exited = true;
  releaseImmersive();
  stopCountdown();
  document.body.classList.remove('started');
  stageMenuEl.classList.add('hidden');
  stageMenuEl.classList.remove('garage-mode');
  // Clean up garage cars
  for (const gc of garageCars) {
    if (gc.car !== car && gc.car?.group) scene.remove(gc.car.group);
  }
  garageCars = [];
  selectedGarageCar = 0;
  startEl.classList.add('hidden');
  endEl.classList.add('hidden');
  thankYouEl.classList.remove('hidden');
  audio.setPaused(true);
}

exitBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  exitGame();
});

homeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (window.history.length > 1) window.history.back();
  else window.location.assign('about:blank');
});

playAgainBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  thankYouEl.classList.add('hidden');
  audio.setPaused(false);
  restartRace({ keepPlaying: true, freshRun: true });
  audio.start();
  audio.setSeed?.(state.mapSeed);
});

restartBtn.addEventListener('click', (event) => { event.stopPropagation(); restartRace({ nextMap: true, keepPlaying: true }); });
modeSunBtn.addEventListener('click', (e) => { e.stopPropagation(); initialModeOffset = 0; applyMode('day'); });
modeMoonBtn.addEventListener('click', (e) => { e.stopPropagation(); initialModeOffset = 1; applyMode('dusk'); });
paintBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!state.unlockPaint) return;
  customPickerEl.classList.add('hidden');
  paintPickerEl.classList.toggle('hidden');
});
hatBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!state.unlockCustomize) return;
  paintPickerEl.classList.add('hidden');
  customPickerEl.classList.toggle('hidden');
});
hornBtn.addEventListener('click', (e) => { e.stopPropagation(); if (!state.unlockCustomize) return; hornIndex = (hornIndex + 1) % hornKinds.length; audio.horn(hornKinds[hornIndex]); });

window.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') input.setKey(event.key, true);
  if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') input.setKey(event.key, true);
  if (event.key === 'Escape') {
    if (document.pointerLockElement === canvas || document.fullscreenElement) return;
    event.preventDefault();
    if (!state.exited && (state.started || state.waitingNextMap)) exitGame();
    return;
  }
  if (event.code === 'KeyF' && !event.repeat) {
    event.preventDefault();
    toggleFullscreen();
    return;
  }
  if (event.code === 'KeyL' && !event.repeat) {
    event.preventDefault();
    toggleMouseLock();
    return;
  }
  if (event.code === 'Space' || event.key === 'Enter') {
    event.preventDefault();
    if (state.waitingNextMap) continueFromStageMenu();
    else startGame();
  }
  if (event.code === 'KeyP' && !event.repeat) {
    event.preventDefault();
    if (!state.started || state.waitingNextMap || isCountdownBlocking(countdown)) return;
    state.turbo = !state.turbo;
    if (state.turbo) audio.horn('toot');
    return;
  }
  if (event.key.startsWith('Arrow')) event.preventDefault();
});
window.addEventListener('keyup', (event) => {
  input.setKey(event.key, false);
});
window.addEventListener('blur', () => { input.blur(); });

muteBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const muted = audio.toggleMute();
  muteBtn.classList.toggle('muted', muted);
  muteBtn.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

/* ---------------- race + start/restart ---------------- */

function paintCountdown(label, previous) {
  countdownValueEl.textContent = label;
  const visible = label !== '';
  countdownEl.classList.toggle('hidden', !visible);
  countdownEl.classList.toggle('go', label === 'GO');
  if (visible && label !== previous) {
    countdownEl.classList.remove('pop');
    void countdownEl.offsetWidth;
    countdownEl.classList.add('pop');
  } else if (!visible) {
    countdownEl.classList.remove('pop');
  }
}

function syncCountdown() {
  const label = countdownLabel(countdown);
  if (label === lastCountdownLabel) return;
  const previous = lastCountdownLabel;
  lastCountdownLabel = label;
  if (label === 'GO') audio.chime();
  paintCountdown(label, previous);
}

function beginCountdown() {
  armCountdown(countdown);
  lastCountdownLabel = '';
  syncCountdown();
}

function stopCountdown() {
  resetCountdown(countdown);
  lastCountdownLabel = '';
  paintCountdown('', '');
}

const race = createRace();
let lastFrame = performance.now();
let cameraSnap = true;
const camRig = createCameraRig();

function resetRunState() {
  sim = createSimState();
  prev = snapshot(sim);
  curr = snapshot(sim);
  state.turbo = false;
  state.s = 0;
  state.offset = 0;
  state.steer = 0;
  state.time = 0;
  state.speed = SPEED_BASE;
  odometerMeters = 0;
  lastOdoDistance = 0;
  audio.reset();
  stepper.reset();
}

function startGame() {
  if (state.started) return;
  resetRunState();
  racers.reset();
  state.started = true;
  if (mode === 'dusk') {
    state.unlockPaint = true;
    state.unlockCustomize = true;
    updateHudLocks();
  }
  document.body.classList.add('started');
  startEl.classList.add('hidden');
  audio.start();
  beginCountdown();
  cameraSnap = true;
  lastFrame = performance.now();
}

function applyMap(seed) {
  state.mapSeed = Number.isFinite(seed) ? seed : 1;
  const map = makeMapConfig(state.mapSeed);
  setActiveMapConfig(map);
  road.setMap?.(map);
  world.setMap?.(map);
  stars.setMap?.(map);
  traffic.setMap?.(map);
  racers.setMap?.(map);
  checkpoints.setMap?.(map);
  nfsHud.invalidateTrack();
  audio.setSeed?.(state.mapSeed);
  return map;
}

function restartRace({ nextMap = false, keepPlaying = false, freshRun = false } = {}) {
  if (nextMap && !freshRun) state.mapSeed = (Number.isFinite(state.mapSeed) ? state.mapSeed : 1) + 1;
  else state.mapSeed = Number.isFinite(state.mapSeed) ? state.mapSeed : 1;

  state.s = 0;
  state.offset = 0;
  state.steer = 0;
  if (!keepPlaying || freshRun) state.score = 0;
  if (freshRun) state.totalLaps = 0;
  state.time = 0;
  state.speed = SPEED_BASE;
  state.phase = 'running';
  state.laps = 0;

  applyMap(state.mapSeed);

  resetRunState();

  restartRaceFromModule(race);

  countEl.textContent = String(state.score);
  combo = 0;
  comboTimer = 0;
  stars.setBurstScale(1);

  stars.reset();
  traffic.reset();
  racers.reset();
  road.reset();
  world.reset();

  input.reset();
  input.clearKeys();

  cameraSnap = true;
  camRig.ready = false;

  lastFrame = performance.now();

  state.started = !!keepPlaying;
  state.waitingNextMap = false;
  state.turbo = false;
  state.exited = false;
  finishedShown = false;
  if (!keepPlaying || freshRun) lapNumEl.textContent = '1';
  stageMenuEl.classList.add('hidden');
  thankYouEl.classList.add('hidden');
  document.body.classList.toggle('started', state.started);
  endEl.classList.add('hidden');
  endEl.classList.remove('shown');
  startEl.classList.toggle('hidden', state.started);

  if (state.started) beginCountdown();
  else stopCountdown();
  totalEl.textContent = String(state.score);
  updateHudLocks();
}



/* ---------------- fixed-step simulation ---------------- */

let sim = createSimState();
let prev = snapshot(sim);
let curr = snapshot(sim);

  const stepper = createStepper((dt) => {
    prev = curr;
    if (!state.started || state.waitingNextMap || isCountdownBlocking(countdown)) {
      // Do not advance the field until Play / Next Map is pressed and the countdown clears.
      world.update(curr.s || 0, curr.time || 0);
      return;
    }
    sim = stepSim(sim, dt, {
      u: input.u(),
      keyTarget: input.keyTarget(),
      speedOverride: state.turbo ? TURBO_SPEED : undefined,
    });
    curr = snapshot(sim);

    const lapNow = Math.floor((Number.isFinite(curr.s) ? curr.s : 0) / CIRCUIT_LENGTH);
    state.laps = lapNow;
    advanceRace(race, dt, { lapNow });
    state.phase = race.phase;

    stars.update(dt, curr.s, curr.offset, curr.time);
    road.update(curr.s);
    world.update(curr.s, curr.time);
    racers.update(dt, curr.s, curr.offset, curr.time, curr.distance);
    traffic.update(dt, curr.s, curr.offset, curr.time);
    checkpoints.update(dt, curr.s);

    const bumped = resolveCarBump(curr, [...racers.slots, ...traffic.slots], {
      carLength: CAR.length,
      carWidth: CAR.width,
      circuitLength: CIRCUIT_LENGTH,
    });
    if (bumped) {
      sim.offset = curr.offset;
      if (curr.time - (state._lastCarBump || 0) > 0.45) {
        audio.boing();
        state._lastCarBump = curr.time;
      }
    }

    // Racer vs traffic collision: keep racers from driving through oncoming traffic.
    // Symmetric nudge apart; skip traffic still fading in.
    for (const racer of racers.slots) {
      for (const t of traffic.slots) {
        if (Number.isFinite(t.fade) && t.fade < 0.3) continue;
        if (resolveCarPairBump(racer, t, {
          carLength: CAR.length,
          carWidth: CAR.width,
          circuitLength: CIRCUIT_LENGTH,
        })) {
          if (curr.time - (state._lastCarBump || 0) > 0.45) {
            audio.boing();
            state._lastCarBump = curr.time;
          }
        }
      }
    }

    // sync render-facing state (sim speed separate from render FPS)
    state.s = curr.s;
    state.offset = curr.offset;
    state.steer = curr.steer;
    state.speed = curr.speed;
    state.time = curr.time;
  });

let finishedShown = false;

/* ---------------- resize ---------------- */

function resize() {
  const w = window.innerWidth || 0;
  const h = window.innerHeight || 0;
  if (w <= 0 || h <= 0) return; // width guard; no NaN
  camera.aspect = aspect();
  camera.updateProjectionMatrix();
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  if (composer) {
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
  }
  if (bloomPass) bloomPass.resolution.set(w, h);
}
window.addEventListener('resize', resize);

/* ---------------- visibility ---------------- */

document.addEventListener('visibilitychange', () => {
  const hidden = document.hidden;
  audio.setPaused(hidden);
  input.setVisible(!hidden);
  if (!hidden) {
    lastFrame = performance.now(); // no dt spike
    stepper.reset(); // accumulator reset
  }
});

/* ---------------- main loop ---------------- */

const carPoint = new THREE.Vector3();
const behindPoint = new THREE.Vector3();

function tick(now) {
  requestAnimationFrame(tick);

  const rawDt = (Number.isFinite(now) ? now : performance.now()) - lastFrame;
  lastFrame = Number.isFinite(now) ? now : performance.now();

  const renderDt = clampDt(rawDt / 1000); // clamp [0,MAX_DT]; non-finite -> 0

  advanceCountdown(countdown, renderDt);
  syncCountdown();

  // fixed-step accumulator; render decoupled
  const result = stepper.advance(renderDt);
  const alpha = Number.isFinite(result.alpha) ? result.alpha : 0;

  const presented = lerpPose(prev, curr, alpha); // same presented pose for car + camera

  // combo slow fade (no penalty)
  if (comboTimer > 0) {
    comboTimer -= renderDt;
    if (comboTimer <= 0) { combo = 0; stars.setBurstScale(1); comboTimer = 0; }
  }

  // car render-only update from presented pose
  if (state.started && !isCountdownBlocking(countdown)) {
    racers.present(alpha, presented.time, presented.distance);
  }
  roadPoint(presented.s, presented.offset, carPoint);
  const lateralVelocity = (curr.offset - prev.offset) / FIXED_DT;
  const curveDrift = clamp((roadYaw(presented.s + 4) - roadYaw(presented.s)) * 0.35, -0.18, 0.18);
  if (state.waitingNextMap) {
    setShowcaseScene(true);
    audio.setShowcase(true);
    showcaseAngle += renderDt * 0.35;
    const baseYaw = roadYaw(presented.s);
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    if (garageCars.length) {
      const selectedVariant = CAR_VARIANTS[variantIndex];
      const selectedCar = garageCars.find((preview) => preview.variant === selectedVariant);
      if (!selectedCar) throw new Error(`Garage preview for ${selectedVariant} is unavailable`);
      for (let i = 0; i < garageCars.length; i++) {
        const gc = garageCars[i];
        gc.car.update({
          x: gc.baseX,
          z: 0,
          yaw: gc.variant === selectedVariant ? showcaseAngle * 0.5 : 0,
          steer: 0,
          speed: 0,
          dt: 0,
          renderDt,
          time: presented.time,
          lateralVelocity: 0,
          distance: 0,
          spinDistance: 0,
        });
      }
      const horizontalHalfFov = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect();
      const lineupWidth = Math.abs(garageCars[garageCars.length - 1].baseX - garageCars[0].baseX) + CAR.width + 2.5;
      const fitDistance = Math.max(12, lineupWidth * 1.25 / (2 * horizontalHalfFov));
      const targetDistance = showcaseFocusActive
        ? Math.max(6, CAR.length * 1.35 / (2 * horizontalHalfFov))
        : fitDistance;
      const targetX = showcaseFocusActive ? selectedCar.baseX : 0;
      const blend = 1 - Math.exp(-renderDt * 4);
      if (showcaseCameraDistance === 0) {
        showcaseCameraX = targetX;
        showcaseCameraDistance = targetDistance;
      } else {
        showcaseCameraX += (targetX - showcaseCameraX) * blend;
        showcaseCameraDistance += (targetDistance - showcaseCameraDistance) * blend;
      }
      camera.position.set(
        showcaseCameraX,
        Math.max(2.6, showcaseCameraDistance * 0.22),
        -showcaseCameraDistance,
      );
      camera.lookAt(showcaseCameraX, 0.95, 0);
    } else {
      car.update({
        x: carPoint.x,
        z: carPoint.z,
        yaw: baseYaw + showcaseAngle * 0.5,
        steer: 0,
        speed: 0,
        dt: 0,
        renderDt,
        time: presented.time,
        lateralVelocity: 0,
        distance: presented.distance,
        spinDistance: presented.distance,
      });
      const camAngle = baseYaw + 0.45;
      camera.position.set(carPoint.x - Math.sin(camAngle) * 6.5, 2.15, carPoint.z - Math.cos(camAngle) * 6.5);
      camera.lookAt(carPoint.x, 0.95, carPoint.z);
    }
  } else {
    audio.setShowcase(false);
    car.update({
      x: carPoint.x,
      z: carPoint.z,
      yaw: roadYaw(presented.s) + presented.steer * 0.65 + curveDrift * 0.5,
      steer: clamp(presented.steer + curveDrift, -0.42, 0.42),
      speed: presented.speed,
      dt: renderDt,
      renderDt,
      time: presented.time,
      lateralVelocity,
      distance: presented.distance,
      spinDistance: presented.distance,
      sparkleBoost: Math.min(combo * 0.03, 0.2) + Math.abs(curveDrift) * 0.15,
    });

    const driveHalfNow = ROAD.driveHalf + Math.max(0, extraDriveHalfAt?.(presented.s) || 0);
    if (state.started && Math.abs(presented.offset) > ROAD.driveHalf * 0.72) {
      const hitSomething = world.hit?.(presented.s, presented.offset);
      if ((hitSomething || Math.abs(presented.offset) > driveHalfNow * 0.86) && presented.time - (state._lastBoing || 0) > 0.45) {
        audio.boing();
        state._lastBoing = presented.time;
      }
    }

    // Sparkle Streak rainbow trail behind car
    roadPoint(presented.s - CAR.length * 0.6, presented.offset, behindPoint);
    sparkleTrail.setIntensity(combo > 0 ? clamp(combo * 0.12, 0, 1) : 0.12);
    sparkleTrail.push(behindPoint.x, 0.3, behindPoint.z, renderDt);

    updateCameraRig(camRig, presented, renderDt, { snap: cameraSnap });
    cameraSnap = false;
    applyCamera(camera, camRig, { speed: presented.speed, baseFov: FOV });
  }

  speedLines.update(renderDt, presented.speed, camera);
  rain.update(renderDt, camera);
  tireSpray.update(renderDt, {
    active: mode === 'dusk' && state.started && !state.waitingNextMap && presented.speed > 22,
    x: carPoint.x,
    z: carPoint.z,
    yaw: roadYaw(presented.s) + presented.steer * 0.65 + curveDrift * 0.5,
    speed: presented.speed,
  });
  audio.update(presented.speed);
  confetti.update(renderDt);

  if (state.started && race.phase === 'finished' && !finishedShown) {
    finishedShown = true;
    state.turbo = false;
    state.speed = 0;
    sim.speed = 0;
    prev.speed = 0;
    curr.speed = 0;
    state.totalLaps = (Number.isFinite(state.totalLaps) ? state.totalLaps : 0) + 1;
    if (state.totalLaps >= 2) state.unlockPaint = true;
    if (state.totalLaps >= 4) state.unlockCustomize = true;
    updateHudLocks();
    audio.cheer();
    confetti.burst(carPoint.x, 1, carPoint.z);

    // Pause on stage menu with car visible:
    // After Lap 1 -> Next Map button
    // After Lap 2 -> Garage (pick new color) -> Continue to Night
    // After Lap 3 -> Garage (hat/horn customization) -> Continue
    // After Lap 4+ -> Garage (model + color + hat/customization) -> Continue to Day
    state.waitingNextMap = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    syncMouseLock(false);
    showcaseAngle = 0;
    const showPaintGarage = state.totalLaps === 2 || state.totalLaps >= 4;
    const showVariantGarage = state.totalLaps >= 4;
    const showCustomGarage = state.totalLaps === 3 || state.totalLaps >= 4;
    const showAnyGarage = showPaintGarage || showVariantGarage || showCustomGarage;
    if (state.totalLaps >= 4) {
      createGarageCars();
    }
    stageMenuEl.classList.toggle('garage-mode', showAnyGarage);
    stageTitleEl.textContent = showAnyGarage ? 'Garage' : 'Next Map';
    garageSwatchesEl.classList.toggle('hidden', !showAnyGarage);
    garageVariantsEl.classList.toggle('hidden', !showVariantGarage);
    garageCustomEl.classList.toggle('hidden', !showCustomGarage);
    nextMapLabel.textContent = showAnyGarage ? 'Continue' : 'Next Map';
    stageMenuEl.classList.remove('hidden');
  }
  if (race.phase !== 'finished') finishedShown = false;

  const dDist = presented.distance - lastOdoDistance;
  if (dDist > 0 && dDist < 50) odometerMeters += dDist;
  lastOdoDistance = presented.distance;

  if (state.started) {
    const playerYawNow = roadYaw(presented.s) + presented.steer * 0.65;
    nfsHud.update({
      playerS: presented.s,
      playerX: carPoint.x,
      playerZ: carPoint.z,
      playerYaw: playerYawNow,
      speed: presented.speed,
      dt: renderDt,
      totalDistance: odometerMeters,
      raceTime: race.elapsed,
      lap: (Number.isFinite(state.laps) ? state.laps : 0) + 1,
      targetLaps: TARGET_LAPS,
      racers: racers.getStandings(),
      shortcutActive: isOnShortcut(presented.s, presented.offset),
      combo,
      turboActive: state.turbo,
    });
  } else if (state.waitingNextMap) {
    nfsHud.update({
      playerS: presented.s,
      playerX: carPoint.x,
      playerZ: carPoint.z,
      playerYaw: roadYaw(presented.s),
      speed: 0,
      dt: renderDt,
      totalDistance: odometerMeters,
      raceTime: race.elapsed,
      lap: (Number.isFinite(state.laps) ? state.laps : 0) + 1,
      targetLaps: TARGET_LAPS,
      racers: racers.getStandings(),
      shortcutActive: false,
      combo,
      turboActive: false,
    });
  }

  updateSunFlare();
  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

resize();
requestAnimationFrame(tick);

// Preserve + extend debugging surface; simulation speed reported separately from render FPS.
applyMap(state.mapSeed);
applyMode('day');
updateHudLocks();

window.__NFM = {
  state,
  get car() { return car; },
  camera,
  stars,
  road,
  world,
  audio,
  input,
  get sim() { return sim; },
  get simState() { return curr; },
  traffic,
  racers,
  countdown,
  race,
  get prev() { return prev; },
  get curr() { return curr; },
  get presented() { return lerpPose(prev, curr, 0); },
  simInfo: { FIXED_DT, MAX_DT, MAX_SUBSTEPS, get accumulator() { return stepper.accumulator; } },
  renderInfo: () => ({ ...renderer.info.render, speed: state.speed, fpsIndependent: true }),
  restartRace,
  startGame,
  CAM_BACK, CAM_HEIGHT, LOOK_AHEAD, FOV, SPEED_BASE, RACE_SECONDS, TARGET_LAPS, CIRCUIT_LENGTH, CAR, ROAD, COUNTDOWN_SECONDS,
  get mode() { return mode; },
  setMode: applyMode,
  applyMap,
  get mapSeed() { return state.mapSeed; },
  CAR_PAINTS,
  CAR_HATS,
};
