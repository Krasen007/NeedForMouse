/**
 * Tiny WebAudio sound kit: a **soft warm low-pass engine** whose pitch
 * follows the car (no sawtooth, lower Q, gentle cutoff, capped volume),
 * a happy chime on star pickup, a gentle soft whoosh for ghosted traffic,
 * and a happy finish cheer. Easy mute. Safe when no AudioContext exists.
 * No assets. No punishing audio.
 */
import { hash } from './rand.js';

const MASTER_GAIN = 0.85;
const ENGINE_GAIN = 0.04; // capped comfortable volume
const FILTER_Q = 0.7; // lower Q than before
const FILTER_BASE = 320;
const FILTER_SPAN = 6;
const ROCK_SCALE = [82.41, 98.0, 110.0, 123.47, 146.83, 164.81];

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineGain = null;
  let engineFilter = null;
  let oscA = null;
  let oscB = null;
  let muted = false;
  let running = false;
  let available = true;
  let nextBeatTime = 0;
  let beatStep = 0;
  let riffSeed = 1;
  let rockPattern = [];

  function generateRockPattern(seed = 1) {
    const s = Number.isFinite(seed) ? seed : 1;
    const out = [];
    for (let i = 0; i < 16; i++) {
      const barRoot = i < 4 ? 0 : i < 8 ? 1 : i < 12 ? 2 : 3;
      const pick = hash(s * 17 + i * 7);
      const bassIdx = pick < 0.65 ? barRoot : Math.min(ROCK_SCALE.length - 1, barRoot + 2);
      const accent = i % 2 === 0 || pick > 0.72;
      const leadIdx = (barRoot + Math.floor(hash(s * 31 + i * 11) * 4)) % ROCK_SCALE.length;
      out.push({
        bass: ROCK_SCALE[bassIdx],
        chord: accent ? ROCK_SCALE[leadIdx] * 2 : 0,
      });
    }
    return out;
  }
  rockPattern = generateRockPattern(1);

  function ensure() {
    if (!available) return false;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }

    const win = typeof window !== 'undefined' ? window : undefined;
    const AudioCtor = win && (win.AudioContext || win.webkitAudioContext);
    if (!AudioCtor) {
      available = false;
      return false;
    }

    try {
      ctx = new AudioCtor();
    } catch (error) {
      console.warn('[need-for-mouse] audio unavailable', error);
      available = false;
      return false;
    }

    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    master.connect(ctx.destination);

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = FILTER_BASE;
    engineFilter.Q.value = FILTER_Q;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    oscA = ctx.createOscillator();
    oscA.type = 'triangle'; // not sawtooth
    oscA.frequency.value = 50;

    oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 100;

    oscA.connect(engineFilter);
    oscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    oscA.start();
    oscB.start();
    return true;
  }

  function start() {
    if (!ensure()) return;
    running = true;
    const now = ctx.currentTime;
    nextBeatTime = now + 0.05;
    beatStep = 0;
    engineGain.gain.cancelScheduledValues(now);
    engineGain.gain.setTargetAtTime(ENGINE_GAIN, now, 0.6);
  }

  function stepRockTrack(now) {
    if (!ctx || !master || muted) return;
    if (nextBeatTime < now - 0.5) nextBeatTime = now;
    while (nextBeatTime < now + 0.22) {
      const idx = beatStep % rockPattern.length;
      const step = rockPattern[idx];
      // Driving rock bassline
      tone(step.bass, nextBeatTime, 0.17, 'triangle', 0.14);
      // Electric power-chord fifths (root + 5th)
      if (step.chord > 0) {
        tone(step.chord, nextBeatTime, 0.18, 'square', 0.085);
        tone(step.chord * 1.498, nextBeatTime, 0.18, 'triangle', 0.09);
      }
      // Punchy kick on 0, 4, 8, 12; snare on 2, 6, 10, 14
      if (idx % 4 === 0) {
        tone(110, nextBeatTime, 0.1, 'sine', 0.16);
      } else if (idx % 4 === 2) {
        tone(360, nextBeatTime, 0.08, 'square', 0.07);
        tone(220, nextBeatTime, 0.09, 'triangle', 0.08);
      }
      nextBeatTime += 0.21;
      beatStep++;
    }
  }

  function setSeed(seed) {
    riffSeed = Number.isFinite(seed) ? seed : 1;
    rockPattern = generateRockPattern(riffSeed);
    beatStep = 0;
  }

  function update(speed) {
    if (!ctx || !running) return;
    if (ctx.state === 'suspended') ctx.resume();
    const s = Number.isFinite(speed) ? speed : 0;
    const now = ctx.currentTime;
    // gentle pitch tied to speed; monotonic
    oscA.frequency.setTargetAtTime(46 + s * 1.2, now, 0.12);
    oscB.frequency.setTargetAtTime(92 + s * 2.4, now, 0.12);
    engineFilter.frequency.setTargetAtTime(FILTER_BASE + s * FILTER_SPAN, now, 0.15);
    stepRockTrack(now);
  }

  function tone(frequency, when, duration, type = 'triangle', volume = 0.12) {
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    const v = Math.min(volume, 0.18);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(v, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + duration + 0.05);
  }

  function horn(kind = 'toot') {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    if (kind === 'boing') { tone(220, now, 0.18, 'sine', 0.09); tone(330, now + 0.03, 0.14, 'triangle', 0.06); return; }
    if (kind === 'bell') { tone(880, now, 0.35, 'sine', 0.08); tone(1320, now + 0.01, 0.28, 'sine', 0.05); return; }
    tone(440, now, 0.2, 'triangle', 0.09); tone(554.37, now + 0.02, 0.18, 'triangle', 0.07);
  }

  function boing() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    tone(180, now, 0.16, 'sine', 0.06);
    tone(260, now + 0.02, 0.12, 'triangle', 0.04);
  }

  function chime() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    tone(1046.5, now, 0.32);
    tone(1318.5, now + 0.07, 0.32);
    tone(1568, now + 0.14, 0.45);
    tone(2093, now + 0.14, 0.28, 'sine', 0.07);
  }

  // gentle soft whoosh for ghosted traffic passing; never punishing
  function whoosh() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    tone(520, now, 0.18, 'sine', 0.05);
    tone(700, now + 0.02, 0.16, 'sine', 0.04);
  }

  // tiny sparkle tick
  function sparkle() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    tone(1760, now, 0.12, 'sine', 0.05);
  }

  // happy finish cheer; never a game-over
  function cheer() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => tone(f, now + i * 0.09, 0.5, 'triangle', 0.12));
    tone(1568, now + notes.length * 0.09, 0.7, 'sine', 0.1);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx && master) {
      master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function setMuted(v) {
    muted = !!v;
    if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, 0.05);
    return muted;
  }

  function setPaused(paused) {
    if (!ctx || !running) return;
    if (paused) ctx.suspend();
    else ctx.resume();
  }

  function reset() {
    if (!ctx || !running) return;
    const now = ctx.currentTime;
    engineGain.gain.cancelScheduledValues(now);
    engineGain.gain.setTargetAtTime(ENGINE_GAIN, now, 0.1);
  }

  return {
    ensure, start, update, chime, whoosh, sparkle, cheer, horn, boing,
    toggleMute, setMuted, setPaused, reset, setSeed,
    get muted() { return muted; },
    get available() { return available; },
    get running() { return running; },
  };
}
