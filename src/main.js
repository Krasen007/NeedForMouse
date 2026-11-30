import * as THREE from 'three';
import { ROAD, roadPoint, roadYaw, createRoad } from './road.js';
import { createCar } from './car.js';
import { createWorld } from './world.js';
import { createStars } from './stars.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const countEl = document.getElementById('count');
const scoreEl = document.getElementById('score');
const muteBtn = document.getElementById('mute');
const cursorEl = document.getElementById('cursor');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1600);

const road = createRoad(scene);
const world = createWorld(scene);
const car = createCar(scene);
const audio = createAudio();

const state = {
  s: 0,
  speed: 21,
  offset: 0,
  steer: 0,
  score: 0,
  started: false,
  time: 0,
};

const stars = createStars(scene, {
  onCollect() {
    state.score += 1;
    countEl.textContent = String(state.score);
    scoreEl.classList.remove('pop');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('pop');
    window.setTimeout(() => scoreEl.classList.remove('pop'), 180);
    audio.chime();
  },
});

/* ---------------- input ---------------- */

const pointer = { u: 0 };
const keys = { left: false, right: false };
let keySteer = 0;

function moveCursor(event) {
  cursorEl.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
}

function readPointer(event) {
  pointer.u = THREE.MathUtils.clamp((event.clientX / window.innerWidth) * 2 - 1, -1, 1);
  document.body.classList.add('has-pointer');
  document.body.classList.toggle('touching', event.pointerType === 'touch');
  moveCursor(event);
}

function startGame() {
  if (state.started) return;
  state.started = true;
  document.body.classList.add('started');
  audio.start();
}

window.addEventListener('pointermove', readPointer, { passive: true });
window.addEventListener('pointerdown', (event) => {
  readPointer(event);
  startGame();
}, { passive: true });

document.getElementById('go').addEventListener('click', (event) => {
  event.stopPropagation();
  startGame();
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') keys.left = true;
  if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') keys.right = true;
  if (event.code === 'Space' || event.key === 'Enter') {
    event.preventDefault();
    startGame();
  }
  if (event.key.startsWith('Arrow')) event.preventDefault();
});

window.addEventListener('keyup', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') keys.left = false;
  if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') keys.right = false;
});

window.addEventListener('blur', () => {
  keys.left = false;
  keys.right = false;
});

muteBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const muted = audio.toggleMute();
  muteBtn.classList.toggle('muted', muted);
  muteBtn.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('visibilitychange', () => {
  audio.setPaused(document.hidden);
});

/* ---------------- camera ---------------- */

const CAM_BACK = 9.5;
const CAM_HEIGHT = 5.0;
const LOOK_AHEAD = 15;

const camPosition = new THREE.Vector3();
const camLook = new THREE.Vector3();
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const carPoint = new THREE.Vector3();
let cameraReady = false;

function updateCamera(s, offset, dt) {
  // The camera follows the road, not the car, so mouse steering visibly
  // slides the car across the screen while the bends steer the view.
  roadPoint(s - CAM_BACK, offset * 0.16, desiredPos);
  desiredPos.y = CAM_HEIGHT;

  roadPoint(s + LOOK_AHEAD, offset * 0.1, desiredLook);
  desiredLook.y = 1.3;

  if (!cameraReady) {
    camPosition.copy(desiredPos);
    camLook.copy(desiredLook);
    cameraReady = true;
  } else {
    const alpha = 1 - Math.exp(-dt * 6);
    camPosition.lerp(desiredPos, alpha);
    camLook.lerp(desiredLook, alpha);
  }

  camera.position.copy(camPosition);
  camera.lookAt(camLook);
}

/* ---------------- resize ---------------- */

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', resize);

/* ---------------- main loop ---------------- */

let lastFrame = performance.now();

function tick(now) {
  requestAnimationFrame(tick);

  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  state.time += dt;

  state.speed = 21 + Math.sin(state.time * 0.35) * 1.6;
  state.s += state.speed * dt;

  const keyTarget = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  keySteer += (keyTarget - keySteer) * (1 - Math.exp(-dt * 7));

  const u = THREE.MathUtils.clamp(pointer.u + keySteer, -1, 1);
  const targetOffset = u * ROAD.driveHalf;

  const previousOffset = state.offset;
  state.offset += (targetOffset - state.offset) * (1 - Math.exp(-dt * 5.5));

  const lateralVelocity = (state.offset - previousOffset) / Math.max(dt, 0.001);
  const steerTarget = THREE.MathUtils.clamp(-lateralVelocity * 0.035, -0.42, 0.42);
  state.steer += (steerTarget - state.steer) * (1 - Math.exp(-dt * 9));

  roadPoint(state.s, state.offset, carPoint);
  car.update({
    x: carPoint.x,
    z: carPoint.z,
    yaw: roadYaw(state.s) + state.steer * 0.65,
    steer: state.steer,
    speed: state.speed,
    dt,
    time: state.time,
  });

  updateCamera(state.s, state.offset, dt);
  road.update(state.s);
  world.update(state.s, state.time);
  stars.update(dt, state.s, state.offset, state.time);
  audio.update(state.speed);

  renderer.render(scene, camera);
}

resize();
requestAnimationFrame(tick);

// Small debugging surface used by the automated playtest.
window.__NFM = { state, car, camera, stars, road };
