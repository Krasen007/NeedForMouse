import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createCheckpoints, CHECKPOINT_FRACTIONS } from '../src/checkpoints.js';
import { CIRCUIT_LENGTH, getActiveMapConfig, makeMapConfig, setActiveMapConfig } from '../src/road.js';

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

test('gates pulse ribbons and expose a safe next-turn beacon', () => {
  const cp = createCheckpoints(new THREE.Scene());
  assert.ok(cp.gates.every((g) => g.ribbonMat));
  cp.update(1 / 60, 0);
  for (const g of cp.gates) {
    assert.ok(Number.isFinite(g.ribbonMat.opacity));
    assert.ok(g.ribbonMat.opacity >= 0.1 && g.ribbonMat.opacity <= 0.34);
  }
  const turn = cp.nextTurn;
  assert.equal(typeof turn.visible, 'boolean');
  assert.ok(Number.isFinite(turn.distance) && Number.isFinite(turn.direction));
  if (typeof document === 'undefined') assert.equal(cp.beacon, null);
  assert.doesNotThrow(() => cp.update(1 / 60, CIRCUIT_LENGTH * 0.5));
  assert.doesNotThrow(() => cp.update(NaN, NaN));
});

test('beacon detects and clears turns and releases its resources on teardown', () => {
  const previousMap = getActiveMapConfig();
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const context = new Proxy({}, {
    get: (target, key) => (key in target ? target[key] : () => {}),
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  });
  globalThis.document = {
    createElement() {
      return { width: 0, height: 0, getContext: () => context };
    },
  };

  try {
    setActiveMapConfig(makeMapConfig(1));
    const scene = new THREE.Scene();
    const cp = createCheckpoints(scene);
    const texture = cp.beacon.material.map;
    const material = cp.beacon.material;
    const ribbons = cp.gates.map((gate) => gate.gate.children.find(
      (child) => child.geometry?.parameters?.width === 0.42,
    ));
    assert.ok(ribbons.every(Boolean));
    let textureDisposed = false;
    let materialDisposed = false;
    const disposedRibbons = new Set();
    texture.addEventListener('dispose', () => { textureDisposed = true; });
    material.addEventListener('dispose', () => { materialDisposed = true; });
    for (const ribbon of ribbons) {
      ribbon.geometry.addEventListener('dispose', () => { disposedRibbons.add(ribbon.geometry); });
    }

    cp.reset();
    cp.setMap();
    assert.equal(textureDisposed, false);
    assert.equal(materialDisposed, false);
    assert.equal(disposedRibbons.size, 0);

    cp.update(1 / 60, 195);
    assert.deepEqual(cp.nextTurn, { visible: true, distance: 140, direction: 1 });
    cp.update(1 / 60, 0);
    assert.deepEqual(cp.nextTurn, { visible: false, distance: 0, direction: 0 });

    cp.dispose();
    cp.dispose();
    assert.equal(textureDisposed, true);
    assert.equal(materialDisposed, true);
    assert.equal(disposedRibbons.size, ribbons.length);
    assert.equal(scene.children.includes(cp.group), false);
  } finally {
    setActiveMapConfig(previousMap);
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  }
});
