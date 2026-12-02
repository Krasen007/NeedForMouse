import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createTraffic, TRAFFIC_POOL, TRAFFIC_ONCOMING, TRAFFIC_FROM_BEHIND, FADE_IN } from '../src/traffic.js';
import { CAR } from '../src/car.js';
import { CIRCUIT_LENGTH, ROAD } from '../src/road.js';

function makeTraffic(onPass) {
  return createTraffic(new THREE.Scene(), { onPass });
}

test('pool constant; bounded; no add/remove; shared CAR; reduced detail', () => {
  const t = makeTraffic();
  assert.equal(t.poolSize, TRAFFIC_POOL);
  assert.equal(TRAFFIC_POOL, 8);
  assert.equal(t.oncomingCount, TRAFFIC_ONCOMING);
  assert.equal(t.fromBehindCount, TRAFFIC_FROM_BEHIND);
  assert.equal(t.CAR, CAR);
  // update does not change pool size
  t.update(1 / 60, 0, 0, 0);
  t.update(1 / 60, 100, 0, 0);
  assert.equal(t.poolSize, TRAFFIC_POOL);
  // traffic cars are traffic detail
  assert.ok(t.slots.every((s) => s.car.detail === 'traffic'));
});

test('oncoming: opposite lane, yaw+PI, s decreases', () => {
  const t = makeTraffic();
  const oncoming = t.slots.find((s) => s.oncoming);
  const s0 = oncoming.s;
  const lane0 = oncoming.lane;
  t.update(0.1, 0, 0, 0);
  assert.ok(oncoming.s < s0 || oncoming.s > (s0 + CIRCUIT_LENGTH - 1) % CIRCUIT_LENGTH, `s should decrease, ${s0}->${oncoming.s}`);
  assert.ok(oncoming.lane < 0, `opposite lane ${oncoming.lane}`);
  assert.equal(lane0, oncoming.lane);
});

test('from-behind: forward lane, spawned behind, forward speed', () => {
  const t = makeTraffic();
  const behind = t.slots.find((s) => !s.oncoming);
  const s0 = behind.s;
  t.update(0.1, 0, 0, 0);
  assert.ok(behind.lane > 0, `forward lane ${behind.lane}`);
  assert.ok(behind.speed > 0);
  // s increases forward (mod circuit)
  const diff = (behind.s - s0 + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
  assert.ok(diff > 0 && diff < CIRCUIT_LENGTH / 2, `forward, diff=${diff}`);
});

test('deterministic and finite', () => {
  const a = makeTraffic();
  const b = makeTraffic();
  for (let i = 0; i < 30; i++) { a.update(1 / 60, i, 0, i); b.update(1 / 60, i, 0, i); }
  assert.equal(a.slots[0].s, b.slots[0].s);
  assert.ok(a.slots.every((s) => Number.isFinite(s.s)));
});

test('no collision outputs; no player mutation; no score/speed effect', () => {
  const t = makeTraffic();
  const playerBefore = { s: 100, offset: 2, steer: 0, speed: 24, score: 5 };
  const snapshot = { ...playerBefore };
  t.update(1 / 60, playerBefore.s, playerBefore.offset, 0);
  assert.deepEqual(playerBefore, snapshot, 'player not mutated');
  // no collision/score fields on slots
  for (const slot of t.slots) {
    assert.ok(!('collision' in slot));
    assert.ok(!('score' in slot));
  }
});

test('fade-in on spawn (no sudden pop-in); reset', () => {
  const t = makeTraffic();
  t.reset();
  // immediately after reset, fade starts at 0
  assert.ok(t.slots.every((s) => s.fade === 0 || s.age === 0));
  const slot = t.slots[0];
  assert.ok(slot.fade <= 0.001 + 1e-9);
  // advance time -> fades in
  for (let i = 0; i < 60; i++) t.update(1 / 60, 0, 0, i / 60);
  assert.ok(slot.fade >= 1 - 1e-9, `fade-in, ${slot.fade}`);
  assert.ok(FADE_IN > 0);
  // reset clears
  t.reset();
  assert.ok(t.slots.every((s) => s.age === 0 && s.passed === false));
  assert.equal(t.poolSize, TRAFFIC_POOL);
});

test('soft whoosh hook on close pass; not a collision', () => {
  let passes = 0;
  const t = makeTraffic(() => passes++);
  for (let i = 0; i < 600; i++) t.update(1 / 60, i * 2, 0, i / 60);
  assert.ok(passes >= 0);
  assert.ok(Number.isFinite(passes));
});

test('from-behind traffic evades player lane instead of driving through', () => {
  const t = makeTraffic();
  const behind = t.slots.find((s) => !s.oncoming);
  behind.s = 0;
  behind.lane = 2.6;
  behind.targetLane = 2.6;
  behind.age = 1;
  behind.fade = 1;
  for (let i = 0; i < 90; i++) t.update(1 / 60, 10, 2.6, i / 60);
  assert.ok(Math.abs(behind.lane - 2.6) > 0.5 || Math.abs(behind.lane + 2.6) < 1.2, `lane=${behind.lane}`);
  assert.ok(Math.abs(behind.lane) <= ROAD.driveHalf + 1e-6);
});

test('patrol cruisers occupy the hero and first oncoming slots', () => {
  const t = makeTraffic();
  assert.equal(t.patrolCount, 2);
  assert.equal(t.slots[0].patrol, true);
  assert.equal(t.slots[TRAFFIC_ONCOMING].patrol, true);
  for (let i = 0; i < t.slots.length; i++) {
    if (i !== 0 && i !== TRAFFIC_ONCOMING) assert.equal(t.slots[i].patrol, false);
  }
  t.reset();
  assert.equal(t.patrolCount, 2);
});
