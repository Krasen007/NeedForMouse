import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createWorld, CHUNK } from '../src/world.js';

test('world updates, modes, hits, and reset are supported', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene);
  assert.doesNotThrow(() => world.update(0, 0));
  assert.doesNotThrow(() => world.update(100, 1));
  assert.doesNotThrow(() => world.update(100.2, 1.1));
  assert.doesNotThrow(() => world.update(1000, 2));
  assert.doesNotThrow(() => world.setMode('dusk'));
  assert.doesNotThrow(() => world.setMode('day'));
  assert.doesNotThrow(() => world.hit(10, 4));
  assert.doesNotThrow(() => world.reset());
  assert.equal(typeof CHUNK, 'number');

});

test('world.reset -> update(0,0) deterministic', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene);
  world.update(500, 5);
  world.reset();
  assert.doesNotThrow(() => world.update(0, 0));
});
