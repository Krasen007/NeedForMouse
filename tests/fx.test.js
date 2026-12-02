import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createTireSpray } from '../src/fx.js';

test('tire spray caps large positive delta time before emitting', () => {
  const scene = new THREE.Scene();
  createTireSpray(scene, { count: 100 }).update(10, { active: true, speed: 23 });

  const positions = scene.children[0].geometry.attributes.position.array;
  const emitted = Array.from({ length: 100 }, (_, i) => positions[i * 3 + 1])
    .filter((y) => y !== -999);
  assert.equal(emitted.length, 10);
});

test('tire spray emits nothing for invalid or nonpositive delta time', () => {
  for (const dt of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
    const scene = new THREE.Scene();
    createTireSpray(scene, { count: 100 }).update(dt, { active: true, speed: 23 });

    const positions = scene.children[0].geometry.attributes.position.array;
    assert.ok(Array.from({ length: 100 }, (_, i) => positions[i * 3 + 1]).every((y) => y === -999));
  }
});
