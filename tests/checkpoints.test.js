import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createCheckpoints, CHECKPOINT_FRACTIONS } from '../src/checkpoints.js';
import { CIRCUIT_LENGTH } from '../src/road.js';

test('createCheckpoints places start/finish gantry and 3 procedural gates', () => {
  const scene = new THREE.Scene();
  let hits = 0;
  const cp = createCheckpoints(scene, { onCheckpoint: () => { hits++; } });
  assert.equal(cp.gates.length, CHECKPOINT_FRACTIONS.length);
  assert.ok(cp.group.children.length >= 4);

  cp.update(1 / 60, 0);
  assert.equal(hits, 0);

  cp.update(1 / 60, CIRCUIT_LENGTH * 0.25 + 2);
  assert.equal(hits, 1);
  assert.equal(cp.gates[0].passed, true);

  cp.reset();
  assert.equal(cp.gates[0].passed, false);
});
