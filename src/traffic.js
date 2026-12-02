/**
 * Pooled 3D traffic. Friendly, rounded, unbranded cartoon cars reusing the
 * shared `createCar` + `CAR` dimensions/wheel anchors with reduced detail.
 * Oncoming cars ride the opposite lane, face reversed (`roadYaw+PI`) and
 * travel `s` decreasing; from-behind cars ride the forward lane, spawn
 * behind and travel forward faster. Ghosted: no collision outputs, no player
 * mutation, no score/speed effect. Deterministic `hash`; bounded pool;
 * fade-in on spawn (no sudden pop-in). `reset()`.
 */
import * as THREE from "three";
import { CIRCUIT_LENGTH, roadPoint, roadYaw, ROAD } from "./road.js";
import { createCar, CAR } from "./car.js";
import { hash } from "./rand.js";
import { clamp } from "./sim.js";

export const TRAFFIC_POOL = 8;
export const TRAFFIC_ONCOMING = 4;
export const TRAFFIC_FROM_BEHIND = 4;
export const ONCOMING_SPEED = 9;
export const BEHIND_SPEED = 34;
export const TRAFFIC_LANE = 2.6; // metres right of center; oncoming uses opposite lane
export const FADE_IN = 0.6; // seconds
export const WHOOSH_RANGE = 6; // gentle soft whoosh proximity; no collision

export const TRAFFIC_PAINT = [
  0xff9a4d, 0x7ee8c0, 0x8ad2ff, 0xffd23f, 0xb7ff4d, 0xc9a7ff, 0xff8fab,
  0x4fe3ff,
];

function wrapCircuit(s) {
  let t = s % CIRCUIT_LENGTH;
  if (t < 0) t += CIRCUIT_LENGTH;
  return t;
}

export function createTraffic(scene, { onPass } = {}) {
  const group = new THREE.Group();
  scene.add(group);

  const point = new THREE.Vector3();
  const slots = [];
  let mapSeed = 1;
  for (let i = 0; i < TRAFFIC_POOL; i++) {
    const oncoming = i < TRAFFIC_ONCOMING;
    const patrol = i === 0 || i === TRAFFIC_ONCOMING;
    const paint = patrol ? 0xf4f7fb : TRAFFIC_PAINT[i % TRAFFIC_PAINT.length];
    const car = createCar(group, { detail: "traffic", paint, patrol });
    const slot = {
      car,
      oncoming,
      patrol,
      s: 0,
      lane: oncoming ? -TRAFFIC_LANE : TRAFFIC_LANE,
      targetLane: oncoming ? -TRAFFIC_LANE : TRAFFIC_LANE,
      speed: oncoming ? ONCOMING_SPEED : BEHIND_SPEED,
      steer: 0,
      age: 0,
      fade: 0,
      passed: false,
      index: i,
    };
    slots.push(slot);
    place(slot, 0);
  }

  function circDist(a, b) {
    const d = Math.abs(wrapCircuit(a) - wrapCircuit(b));
    return Math.min(d, CIRCUIT_LENGTH - d);
  }

  function ensureClearS(candidateS, selfSlot) {
    let s = wrapCircuit(candidateS);
    for (let attempt = 0; attempt < 16; attempt++) {
      let conflict = circDist(s, 0) < 42;
      if (!conflict) {
        for (const other of slots) {
          if (other === selfSlot || other.age === undefined) continue;
          const minGap = other.oncoming === selfSlot.oncoming ? 75 : 30;
          if (circDist(s, other.s) < minGap) {
            conflict = true;
            break;
          }
        }
      }
      if (!conflict) return s;
      s = wrapCircuit(s + 54);
    }
    return s;
  }

  function baseSpawn(slot) {
    const i = slot.index + mapSeed * 17;
    slot.targetLane = slot.oncoming ? -TRAFFIC_LANE : TRAFFIC_LANE;
    slot.lane = slot.targetLane;
    slot.steer = 0;
    if (slot.oncoming) {
      slot.speed = ONCOMING_SPEED;
      slot.s = ensureClearS(
        140 + slot.index * (CIRCUIT_LENGTH / TRAFFIC_ONCOMING) + hash(i + 3) * 40,
        slot,
      );
    } else {
      const hSpeed = hash(slot.index * 19 + mapSeed * 31);
      const isCatchable = slot.index % 2 === 0;
      slot.speed = isCatchable ? 17 + hSpeed * 4.5 : 28 + hSpeed * 5.5;
      const idxF = slot.index - TRAFFIC_ONCOMING;
      const rawS = isCatchable
        ? 130 + idxF * 110 + hash(i + 7) * 40
        : -70 - idxF * 65 + hash(i + 7) * 25;
      slot.s = ensureClearS(rawS, slot);
    }
    slot.age = 0;
    slot.fade = 0;
    slot.passed = false;
  }

  function place(slot, time) {
    roadPoint(slot.s, slot.lane, point);
    const yaw = roadYaw(slot.s) + (slot.oncoming ? Math.PI : 0);
    const fade = clamp(slot.fade, 0, 1);
    slot.car.update({
      x: point.x,
      z: point.z,
      yaw,
      steer: slot.steer || 0,
      speed: slot.speed,
      dt: 0,
      time,
      distance: slot.oncoming ? -slot.s : slot.s,
    });
    slot.car.group.scale.setScalar(0.001 + 0.999 * fade);
    slot.car.group.visible = fade > 0.001;
  }

  for (const slot of slots) baseSpawn(slot);

  function update(dt, playerS = 0, playerOffset = 0, time = 0) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const ps = Number.isFinite(playerS) ? playerS : 0;
    const po = clamp(playerOffset, -ROAD.driveHalf, ROAD.driveHalf);

    for (const slot of slots) {
      slot.age += safeDt;
      slot.fade = clamp(slot.age / FADE_IN, 0, 1);

      if (slot.oncoming) {
        slot.s = wrapCircuit(slot.s - slot.speed * safeDt);
        const aheadDist = (slot.s - ps + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
        const lateralGap = Math.abs(slot.lane - po);
        if (aheadDist < 44 && lateralGap < 2.2) {
          slot.targetLane = po <= -0.5 ? TRAFFIC_LANE * 0.45 : -TRAFFIC_LANE;
        } else if (aheadDist > 60) {
          slot.targetLane = -TRAFFIC_LANE;
        }
      } else {
        const aheadDist = (slot.s - ps + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
        const behindDist = (ps - slot.s + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
        const approachingFromBehind = behindDist > 0 && behindDist < 42;
        const besidePlayer = aheadDist < 14 || behindDist < 14;
        const lateralGap = Math.abs(slot.lane - po);

        // Check if oncoming lane is busy nearby so we don't swerve crazily into oncoming cars
        let oncomingNearLeft = false;
        for (const other of slots) {
          if (!other.oncoming) continue;
          if (circDist(slot.s, other.s) < 55) {
            oncomingNearLeft = true;
            break;
          }
        }

        let stepSpeed = slot.speed;
        if ((approachingFromBehind || besidePlayer) && lateralGap < 2.6) {
          if (po >= 0 && oncomingNearLeft) {
            slot.targetLane = ROAD.driveHalf - 0.9;
            stepSpeed = Math.min(slot.speed, 21);
          } else {
            slot.targetLane = po >= 0 ? -(TRAFFIC_LANE + 0.4) : TRAFFIC_LANE + 0.6;
          }
        } else if (behindDist > 55 && aheadDist > 30) {
          slot.targetLane = TRAFFIC_LANE;
        }

        slot.s = wrapCircuit(slot.s + stepSpeed * safeDt);
        if (
          aheadDist > 180 &&
          aheadDist < CIRCUIT_LENGTH - 150 &&
          slot.age > 2
        ) {
          const hRespawn = hash(slot.index * 13 + Math.floor(time) + mapSeed);
          const rawS =
            slot.speed > 24 ? ps - 75 - hRespawn * 50 : ps + 115 + hRespawn * 55;
          slot.s = ensureClearS(rawS, slot);
          slot.age = 0;
          slot.fade = 0;
          slot.passed = false;
        }
        if (
          behindDist > 150 &&
          behindDist < CIRCUIT_LENGTH - 180 &&
          slot.age > 2 &&
          slot.speed < 24
        ) {
          const hRespawn = hash(slot.index * 23 + Math.floor(time) + mapSeed);
          slot.s = ensureClearS(ps + 115 + hRespawn * 55, slot);
          slot.age = 0;
          slot.fade = 0;
          slot.passed = false;
        }
      }

      const prevLane = slot.lane;
      slot.lane +=
        (slot.targetLane - slot.lane) * (1 - Math.exp(-safeDt * 3.4));
      slot.lane = clamp(
        slot.lane,
        -(ROAD.driveHalf - 1.0),
        ROAD.driveHalf - 1.0,
      );
      slot.steer = clamp(
        ((slot.lane - prevLane) / Math.max(1e-3, safeDt)) * 0.04,
        -0.35,
        0.35,
      );

      roadPoint(slot.s, slot.lane, point);
      const playerPoint = roadPoint(ps, po, new THREE.Vector3());
      const dx = point.x - playerPoint.x;
      const dz = point.z - playerPoint.z;
      const dist = Math.hypot(dx, dz);
      if (dist < WHOOSH_RANGE && !slot.passed) {
        slot.passed = true;
        if (onPass) onPass(slot);
      } else if (dist > WHOOSH_RANGE * 1.5) {
        slot.passed = false;
      }

      place(slot, Number.isFinite(time) ? time : 0);
    }
  }

  function reset(nextSeed = mapSeed) {
    mapSeed = Number.isFinite(nextSeed) ? nextSeed : mapSeed;
    for (const slot of slots) {
      baseSpawn(slot);
      place(slot, 0);
    }
  }

  function setMap(map) {
    if (map && Number.isFinite(map.seed)) mapSeed = map.seed;
    reset(mapSeed);
  }

  return {
    update,
    reset,
    setMap,
    group,
    slots,
    get poolSize() {
      return slots.length;
    },
    get oncomingCount() {
      return slots.filter((s) => s.oncoming).length;
    },
    get fromBehindCount() {
      return slots.filter((s) => !s.oncoming).length;
    },
    get patrolCount() {
      return slots.filter((s) => s.patrol).length;
    },
    CAR,
    TRAFFIC_POOL,
  };
}
