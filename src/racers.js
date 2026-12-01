/**
 * Three AI starter cars on the front grid. They use the same measured chassis
 * and wheel anchors as the player but different body variants, launch only
 * after the countdown, and stay ghosted so traffic behavior is untouched.
 */
import * as THREE from 'three';
import { CIRCUIT_LENGTH, roadPoint, roadYaw, ROAD } from './road.js';
import { createCar } from './car.js';
import { clamp } from './sim.js';

export const RACER_GRID = [
  { name: 'Claire', variant: 'hatch', paint: 0xff9a4d, s: 7, lane: -2.7, speed: 29.2, phase: 0.4 },
  { name: 'Jack', variant: 'muscle', paint: 0x4fe3ff, s: 7, lane: 2.7, speed: 30.6, phase: 1.9 },
  { name: 'Daryl', variant: 'pickup', paint: 0xb07bff, s: 13, lane: 0, speed: 28.0, phase: 3.2 },
];

export const RACER_COUNT = RACER_GRID.length;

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
  const slots = RACER_GRID.map((spec, index) => ({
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
    steer: 0,
    age: 0,
    distance: 0,
  }));

  function place(slot, time) {
    roadPoint(slot.s, slot.lane, point);
    slot.car.update({
      x: point.x,
      z: point.z,
      yaw: roadYaw(slot.s),
      steer: slot.steer,
      speed: slot.speed,
      dt: 0,
      time,
      distance: slot.distance,
      spinDistance: slot.distance,
    });
  }

  function reset() {
    for (const slot of slots) {
      const spec = RACER_GRID[slot.index];
      slot.s = spec.s;
      slot.lane = spec.lane;
      slot.targetLane = spec.lane;
      slot.speed = 0;
      slot.steer = 0;
      slot.age = 0;
      slot.distance = spec.s;
      place(slot, 0);
    }
  }

  function update(dt, playerS = 0, playerOffset = 0, time = 0) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const ps = Number.isFinite(playerS) ? playerS : 0;
    const po = clamp(playerOffset, -ROAD.driveHalf, ROAD.driveHalf);
    const safeTime = Number.isFinite(time) ? time : 0;

    for (const slot of slots) {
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
      slot.steer = clamp(((slot.lane - prevLane) / Math.max(1e-3, safeDt)) * 0.04, -0.35, 0.35);

      slot.s += slot.speed * safeDt;
      slot.distance += slot.speed * safeDt;
      slot.targetLane = targetLane;
      place(slot, safeTime);
    }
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
    reset,
    setMap,
    getStandings,
    get poolSize() {
      return slots.length;
    },
  };
}
