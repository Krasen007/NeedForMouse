/**
 * Three AI starter cars on the front grid. They use the same measured chassis
 * and wheel anchors as the player but different body variants, launch only
 * after the countdown, and stay ghosted so traffic behavior is untouched.
 */
import * as THREE from 'three';
import { CIRCUIT_LENGTH, roadPoint, roadYaw, ROAD } from './road.js';
import { createCar } from './car.js';
import { clamp } from './sim.js';
import { formatOrdinal } from './hud.js';

export const RACER_GRID = [
  { name: 'Claire', variant: 'hatch', paint: 0xff9a4d, s: 7, lane: -2.7, speed: 29.2, phase: 0.4 },
  { name: 'Jack', variant: 'muscle', paint: 0x4fe3ff, s: 7, lane: 2.7, speed: 30.6, phase: 1.9 },
  { name: 'Daryl', variant: 'pickup', paint: 0xb07bff, s: 13, lane: 0, speed: 28.0, phase: 3.2 },
];

export const RACER_COUNT = RACER_GRID.length;

function makeNameplate(slot) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.scale.set(2.5, 0.62, 1);
  sprite.position.set(0, 2.55, 0);
  slot.car.group.add(sprite);
  return { canvas, ctx, texture, sprite, rank: 0 };
}

function drawNameplate(slot, rank) {
  const plate = slot.plate;
  if (!plate) return;
  const { canvas, ctx, texture } = plate;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(6, 18, 26, 0.78)';
  ctx.fillRect(4, 8, w - 8, h - 16);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.88)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 8, w - 8, h - 16);
  ctx.fillStyle = '#eaffff';
  ctx.font = 'bold 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${formatOrdinal(rank)} ${RACER_GRID[slot.index].name}`, w / 2, h / 2 + 1);
  texture.needsUpdate = true;
}

function signedCircuitDistance(a, b) {
  const half = CIRCUIT_LENGTH / 2;
  let d = (a - b + half) % CIRCUIT_LENGTH;
  if (d < 0) d += CIRCUIT_LENGTH;
  return d - half;
}

export function createRacers(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const point = new THREE.Vector3();
  const slots = RACER_GRID.map((spec, index) => {
    const slot = {
      car: createCar(group, { detail: 'racer', paint: spec.paint, variant: spec.variant }),
      index,
      variant: spec.variant,
      baseLane: spec.lane,
      lane: spec.lane,
      targetLane: spec.lane,
      phase: spec.phase,
      targetSpeed: spec.speed,
      speed: 0,
      s: spec.s,
      prevS: spec.s,
      prevLane: spec.lane,
      prevSteer: 0,
      prevDistance: spec.s,
      steer: 0,
      age: 0,
      distance: 0,
      plate: null,
      rank: 0,
    };
    slot.plate = makeNameplate(slot);
    return slot;
  });
  const rankOrder = new Array(slots.length);

  function place(slot, time, sVal = slot.s, laneVal = slot.lane, steerVal = slot.steer, distVal = slot.distance) {
    roadPoint(sVal, laneVal, point);
    slot.car.update({
      x: point.x,
      z: point.z,
      yaw: roadYaw(sVal) + steerVal * 0.35,
      steer: steerVal,
      speed: slot.speed,
      dt: 0,
      time,
      distance: distVal,
      spinDistance: distVal,
    });
  }

  function updateNameplates(playerDistance = 0) {
    const pd = Number.isFinite(playerDistance) ? playerDistance : 0;
    for (const slot of slots) {
      let rank = 1;
      for (const other of slots) {
        if (other.distance > slot.distance) rank++;
      }
      if (pd > slot.distance) rank++;
      slot.rank = rank;
      if (slot.plate && slot.plate.rank !== slot.rank) {
        slot.plate.rank = slot.rank;
        drawNameplate(slot, slot.rank);
      }
    }
  }

  function reset() {
    for (const slot of slots) {
      const spec = RACER_GRID[slot.index];
      slot.s = spec.s;
      slot.prevS = spec.s;
      slot.lane = spec.lane;
      slot.prevLane = spec.lane;
      slot.targetLane = spec.lane;
      slot.speed = 0;
      slot.steer = 0;
      slot.prevSteer = 0;
      slot.age = 0;
      slot.distance = spec.s;
      slot.prevDistance = spec.s;
      slot.rank = 0;
      if (slot.plate) slot.plate.rank = 0;
      place(slot, 0);
    }
    updateNameplates(0);
  }

  function update(dt, playerS = 0, playerOffset = 0, time = 0, playerDistance = undefined) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const ps = Number.isFinite(playerS) ? playerS : 0;
    const po = clamp(playerOffset, -ROAD.driveHalf, ROAD.driveHalf);
    const safeTime = Number.isFinite(time) ? time : 0;
    const pd = Number.isFinite(playerDistance) ? playerDistance : Math.max(0, ps);

    for (const slot of slots) {
      slot.prevS = slot.s;
      slot.prevLane = slot.lane;
      slot.prevSteer = slot.steer;
      slot.prevDistance = slot.distance;

      slot.age += safeDt;
      const launchSpeed = slot.targetSpeed + Math.sin(safeTime * 0.35 + slot.phase) * 0.5;
      slot.speed += (launchSpeed - slot.speed) * (1 - Math.exp(-safeDt * 2.8));

      let targetLane = slot.baseLane + Math.sin(safeTime * 0.55 + slot.phase) * 0.32;
      const playerDistance = signedCircuitDistance(slot.s, ps);
      if (Math.abs(playerDistance) < 10 && Math.abs(slot.lane - po) < 2.4) {
        targetLane = po >= slot.lane ? slot.baseLane - 1.6 : slot.baseLane + 1.6;
      }
      for (const other of slots) {
        if (other === slot) continue;
        const gap = signedCircuitDistance(slot.s, other.s);
        if (Math.abs(gap) < 7 && Math.abs(slot.lane - other.lane) < 1.7) {
          targetLane += slot.lane >= other.lane ? 0.9 : -0.9;
        }
      }
      targetLane = clamp(targetLane, -(ROAD.driveHalf - 1), ROAD.driveHalf - 1);

      const prevLane = slot.lane;
      slot.lane += (targetLane - slot.lane) * (1 - Math.exp(-safeDt * 2.6));
      slot.lane = clamp(slot.lane, -(ROAD.driveHalf - 1), ROAD.driveHalf - 1);
      const steerTarget = safeDt > 0 ? clamp(((slot.lane - prevLane) / safeDt) * 0.03, -0.28, 0.28) : 0;
      slot.steer += (steerTarget - slot.steer) * (1 - Math.exp(-safeDt * 8));

      slot.s += slot.speed * safeDt;
      slot.distance += slot.speed * safeDt;
      slot.targetLane = targetLane;
      place(slot, safeTime);
    }
    updateNameplates(pd);
  }

  function present(alpha = 1, time = 0, playerDistance = undefined) {
    const a = Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1;
    const t = Number.isFinite(time) ? time : 0;
    for (const slot of slots) {
      const s = slot.prevS + (slot.s - slot.prevS) * a;
      const lane = slot.prevLane + (slot.lane - slot.prevLane) * a;
      const steer = slot.prevSteer + (slot.steer - slot.prevSteer) * a;
      const dist = slot.prevDistance + (slot.distance - slot.prevDistance) * a;
      place(slot, t, s, lane, steer, dist);
    }
    if (Number.isFinite(playerDistance)) updateNameplates(playerDistance);
  }

  function setMap() {
    reset();
  }

  function getStandings() {
    return slots.map((slot) => ({
      name: RACER_GRID[slot.index].name,
      s: slot.s,
      lane: slot.lane,
      distance: slot.distance,
    }));
  }

  reset();

  return {
    group,
    slots,
    update,
    present,
    reset,
    setMap,
    getStandings,
    get poolSize() {
      return slots.length;
    },
    get nameplateCount() {
      return slots.filter((s) => s.plate && s.plate.sprite).length;
    },
    get nameplateRanks() {
      return slots.map((s) => s.rank);
    },
  };
}
