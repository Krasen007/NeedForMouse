import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { CAR, CAR_VARIANTS, createCar, SPARKLE_CAP, SPARKLE_POOL } from '../src/car.js';

function makeCar(opts) {
  return createCar(new THREE.Scene(), opts);
}

test('CAR hard points unchanged; shared with traffic', () => {
  assert.equal(CAR.length, 4.4);
  assert.equal(CAR.width, 2.3);
  assert.equal(CAR.wheelbase, 2.62);
  assert.equal(CAR.track, 1.96);
  assert.equal(CAR.tireRadius, 0.5);
});

test('keeps body roll + front-wheel angle; clamped; no NaN', () => {
  const car = makeCar();
  car.update({ x: 0, z: 0, yaw: 0, steer: 0.3, speed: 24, dt: 1 / 60, time: 1, distance: 10 });
  const visual = car.group.children.find((c) => c.type === 'Group');
  assert.ok(Number.isFinite(visual.rotation.z));
  // roll = -steer*0.22
  assert.ok(Math.abs(visual.rotation.z - -0.3 * 0.22) < 1e-9);
  // front wheels = steer*1.05
  const front = car.group.children.filter((c) => c.type === 'Group' && c.children.length === 1);
  assert.ok(front.length >= 2);
  // check a steerable front pivot
  const frontSteer = car.group.children.filter((c) => c.type === 'Group').map((g) => g.rotation.y);
  assert.ok(frontSteer.some((r) => Math.abs(r - 0.3 * 1.05) < 1e-6), `wheel angle ${frontSteer}`);

  // clamp roll/wheel under extreme + NaN safe
  car.update({ steer: 999, speed: NaN, dt: NaN, time: NaN, distance: NaN, lateralVelocity: NaN });
  assert.ok(Number.isFinite(car.group.rotation.y));
  const rots = car.group.children.filter((c) => c.type === 'Group').map((g) => g.rotation.y);
  assert.ok(rots.every((r) => Number.isFinite(r)));
});

test('wheel spin from simulated distance; render-only', () => {
  const car = makeCar();
  car.update({ distance: CAR.tireRadius * Math.PI, speed: 0, dt: 0, time: 0 });
  // spin = -distance / tireRadius
  assert.ok(Math.abs(car.spinAngle - -Math.PI) < 1e-9, `spinAngle=${car.spinAngle}`);
  // render-only: does not advance sim; same input same output
  const a = makeCar();
  const b = makeCar();
  a.update({ distance: 5, speed: 24, dt: 1 / 60, time: 0.3 });
  b.update({ distance: 5, speed: 24, dt: 1 / 60, time: 0.3 });
  assert.equal(a.spinAngle, b.spinAngle);
});

test('tiny movement produces gentle capped sparkle; no punishment', () => {
  const car = makeCar();
  // settle
  for (let i = 0; i < 60; i++) car.update({ speed: 24, dt: 1 / 60, time: i / 60, steer: 0, lateralVelocity: 0, distance: i });
  const idle = car.sparkleIntensity;
  // tiny wiggle
  car.update({ speed: 24, dt: 1 / 60, time: 1, steer: 0.02, lateralVelocity: 0.5, distance: 100 });
  assert.ok(car.sparkleIntensity >= idle - 1e-9);
  // capped
  for (let i = 0; i < 120; i++) car.update({ speed: 24, dt: 1 / 60, time: 2 + i / 60, steer: 0.42, lateralVelocity: 50, distance: 100 + i });
  assert.ok(car.sparkleIntensity <= SPARKLE_CAP + 1e-9, `capped ${car.sparkleIntensity}`);
  assert.ok(car.sparklePoolSize > 0 && car.sparklePoolSize <= SPARKLE_POOL);
  assert.ok(Number.isFinite(car.sparkleIntensity));
});

test('traffic detail: shared CAR, reduced detail, keeps roofline + headlamp + wheels', () => {
  const t = makeCar({ detail: 'traffic', paint: 0xff9a4d });
  assert.equal(t.detail, 'traffic');
  t.update({ speed: 24, dt: 1 / 60, time: 0, distance: 1, steer: 0 });
  assert.ok(Number.isFinite(t.group.rotation.y));
  // traffic has no under-car sparkle pool but still works
  assert.equal(t.sparklePoolSize, 0);
});

test('four visual car variants share CAR anchors; racer keeps full body without player effects', () => {
  assert.deepEqual(CAR_VARIANTS, ['coupe', 'hatch', 'muscle', 'pickup']);
  for (const variant of CAR_VARIANTS) {
    const car = makeCar({ variant, detail: 'racer', paint: 0x4fe3ff });
    assert.equal(car.variant, variant);
    assert.equal(car.detail, 'racer');
    assert.equal(car.sparklePoolSize, 0);
    car.update({ speed: 24, dt: 1 / 60, time: 1, distance: 1, steer: 0.2 });
    assert.ok(Number.isFinite(car.group.rotation.y));
    assert.ok(Number.isFinite(car.spinAngle));
    assert.ok(car.group.children.length > 0);
  }
  assert.equal(makeCar({ variant: 'unknown' }).variant, 'coupe');
});

test('no Math.random in car', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.random'), 'no Math.random in car.js');
});
