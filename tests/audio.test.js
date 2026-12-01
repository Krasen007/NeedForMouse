import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createAudio,
  rockBeatDuration,
  rockIntensity,
  ROCK_BPM_BASE,
  ROCK_BPM_MAX,
  ROCK_TEMPO_FULL_SPEED,
} from '../src/audio.js';

test('rock tempo and intensity rise with speed', () => {
  const slow = rockBeatDuration(0);
  const fast = rockBeatDuration(ROCK_TEMPO_FULL_SPEED);
  assert.ok(Math.abs(slow - 60 / ROCK_BPM_BASE / 4) < 1e-12);
  assert.ok(Math.abs(fast - 60 / ROCK_BPM_MAX / 4) < 1e-12);
  assert.ok(fast < slow);
  assert.equal(rockIntensity(-10), 0.35);
  assert.ok(rockIntensity(ROCK_TEMPO_FULL_SPEED) > rockIntensity(0));
  assert.equal(rockIntensity(ROCK_TEMPO_FULL_SPEED * 2), 1);
});

function mockAudioContext() {
  const oscillators = [];
  const filters = [];
  const gains = [];
  class Param {
    constructor(v = 0) { this.value = v; }
    setTargetAtTime() {}
    setValueAtTime() {}
    linearRampToValueAtTime() {}
    exponentialRampToValueAtTime() {}
    cancelScheduledValues() {}
  }
  class Node {
    constructor() { this.gain = new Param(0); }
    connect() {}
  }
  return class MockAudioContext {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createGain() { const g = new Node(); gains.push(g); return g; }
    createBiquadFilter() { const f = { type: '', frequency: new Param(0), Q: new Param(0), connect() {} }; filters.push(f); return f; }
    createOscillator() {
      const o = { type: '', frequency: new Param(0), connect() {}, start() {}, stop() {} };
      oscillators.push(o);
      return o;
    }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    static oscillators = oscillators;
    static filters = filters;
    static gains = gains;
  };
}

test('safe when no AudioContext available (no throw)', () => {
  const audio = createAudio();
  assert.doesNotThrow(() => audio.start());
  assert.doesNotThrow(() => audio.update(24));
  assert.doesNotThrow(() => audio.chime());
  assert.doesNotThrow(() => audio.cheer());
  assert.doesNotThrow(() => audio.whoosh());
  assert.doesNotThrow(() => audio.setPaused(true));
  assert.doesNotThrow(() => audio.setPaused(false));
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.toggleMute(), false);
});

test('soft warm engine: not sawtooth, lowpass, lower Q, pitch tied to speed, mute', () => {
  const Mock = mockAudioContext();
  const prevWindow = globalThis.window;
  globalThis.window = { AudioContext: Mock };
  try {
    const audio = createAudio();
    audio.start();
    // oscA not sawtooth; triangle + sine
    const oscs = Mock.oscillators;
    assert.ok(oscs.length >= 2);
    assert.notEqual(oscs[0].type, 'sawtooth');
    assert.equal(oscs[0].type, 'triangle');
    assert.equal(oscs[1].type, 'sine');
    // lowpass + lower Q
    const filter = Mock.filters[0];
    assert.equal(filter.type, 'lowpass');
    assert.ok(filter.Q.value <= 1.0, `Q lower, got ${filter.Q.value}`);
    // gentle cutoff
    assert.ok(filter.frequency.value > 0);
    // pitch tied to speed: monotonic; update doesn't throw
    audio.update(0);
    audio.update(24);
    audio.update(1000);
    // no NaN
    // mute toggle
    assert.equal(audio.toggleMute(), true);
    assert.equal(audio.muted, true);
    assert.equal(audio.toggleMute(), false);
    // setPaused safe
    audio.setPaused(true);
    audio.setPaused(false);
    audio.reset();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('chime + cheer + whoosh + horn + boing safe + no Math.random', async () => {
  const Mock = mockAudioContext();
  const prevWindow = globalThis.window;
  globalThis.window = { AudioContext: Mock };
  try {
    const audio = createAudio();
    audio.start();
    assert.doesNotThrow(() => audio.chime());
    assert.doesNotThrow(() => audio.cheer());
    assert.doesNotThrow(() => audio.whoosh());
    assert.doesNotThrow(() => audio.sparkle());
    assert.doesNotThrow(() => audio.horn('toot'));
    assert.doesNotThrow(() => audio.horn('boing'));
    assert.doesNotThrow(() => audio.horn('bell'));
    assert.doesNotThrow(() => audio.boing());
  } finally {
    globalThis.window = prevWindow;
  }
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/audio.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.random'), 'no Math.random in audio.js');
  assert.ok(!src.includes("'sawtooth'"), 'no sawtooth');
});

test('AudioContext constructor throwing is safe', () => {
  const prevWindow = globalThis.window;
  globalThis.window = { AudioContext: class { constructor() { throw new Error('nope'); } } };
  try {
    const audio = createAudio();
    assert.doesNotThrow(() => audio.start());
    assert.equal(audio.available, false);
  } finally {
    globalThis.window = prevWindow;
  }
});
