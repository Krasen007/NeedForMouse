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
export const ROCK_BPM_BASE = 55;
export const ROCK_BPM_MAX = 110;
export const ROCK_TEMPO_FULL_SPEED = 42;

function rockSpeedFactor(speed) {
  const s = Number.isFinite(speed) ? speed : 0;
  return Math.min(1, Math.max(0, s / ROCK_TEMPO_FULL_SPEED));
}

export function rockBeatDuration(speed) {
  const bpm = ROCK_BPM_BASE + rockSpeedFactor(speed) * (ROCK_BPM_MAX - ROCK_BPM_BASE);
  return 60 / bpm / 4;
}

export function rockIntensity(speed) {
  return 0.35 + rockSpeedFactor(speed) * 0.65;
}

/** Create a white-noise buffer for drums (snare/hi-hat) using deterministic hash. */
function createNoiseBuffer(ctx) {
  const length = ctx.sampleRate * 0.5;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  return buffer;
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineGain = null;
  let engineFilter = null;
  let oscA = null;
  let oscB = null;
  let noiseBuffer = null;
  let muted = false;
  let running = false;
  let available = true;
  let nextBeatTime = 0;
  let beatStep = 0;
  let riffSeed = 1;
  let rockPattern = [];
  let lastSpeed = 0;
  let showcase = false;
  let paused = false;
  let slowThemeNextTime = 0;
  let slowThemeStep = 0;

  function generateRockPattern(seed = 1) {
    const s = Number.isFinite(seed) ? seed : 1;
    const out = [];
    const bridgeRoots = [130.81, 146.83, 164.81, 123.47]; // C3, D3, E3, B2
    const leadNotes = [329.63, 392.0, 440.0, 493.88, 587.33, 659.25]; // E4..E5 pentatonic
    for (let i = 0; i < 64; i++) {
      const bar = Math.floor(i / 16);
      const stepInBar = i % 16;
      const isBridge = bar === 2;
      const isFill = bar === 3 && stepInBar >= 10;
      const phrase = Math.floor(stepInBar / 4);
      const pick = hash(s * 17 + i * 7);
      const pick2 = hash(s * 53 + i * 13);

      // Bass: vary the scale offset per seed so different maps get different basslines
      const bassOffset = Math.floor(pick2 * 3); // 0,1,2
      const bassIdx = isBridge
        ? phrase
        : Math.min(ROCK_SCALE.length - 1, phrase + bassOffset + (pick < 0.5 ? 0 : 2));
      const bass = isBridge ? bridgeRoots[phrase] : ROCK_SCALE[bassIdx];

      // Drum pattern variations per seed (deterministic but different per map)
      const kickOn = stepInBar % 4 === 0 || (pick2 > 0.8 && stepInBar % 8 === 4);
      const snareOn = stepInBar % 4 === 2 || (pick2 > 0.85 && stepInBar % 8 === 6);
      const hatOn = stepInBar % 2 === 1;

      const accent = stepInBar % 2 === 0 || pick > 0.7;
      const chordIdx = (phrase + Math.floor(hash(s * 31 + i * 11) * 4)) % ROCK_SCALE.length;
      const chord = accent ? ROCK_SCALE[chordIdx] * 2 : 0;

      let lead = 0;
      if (isBridge && stepInBar % 2 === 1) {
        lead = leadNotes[(phrase + stepInBar + Math.floor(pick * 3)) % leadNotes.length];
      } else if (isFill) {
        lead = leadNotes[(stepInBar - 10) % leadNotes.length];
      } else if (stepInBar % 4 === 3 && pick > 0.45) {
        lead = leadNotes[Math.floor(hash(s * 43 + i) * leadNotes.length)];
      }

      out.push({ bass, chord, lead, fill: isFill, stepInBar, kickOn, snareOn, hatOn });
    }
    return out;
  }
  rockPattern = generateRockPattern(1);

  function ensure() {
    if (!available) return false;
    if (ctx) {
      if (ctx.state === 'suspended') Promise.resolve(ctx.resume()).catch(console.warn);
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

    // Create noise buffer once for drums (guard for mock contexts)
    if (typeof ctx.createBuffer === 'function') {
      noiseBuffer = createNoiseBuffer(ctx);
    }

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
    const energy = rockIntensity(lastSpeed);
    const beatDuration = rockBeatDuration(lastSpeed);
    const drive = 0.85 + energy * 0.25;
    while (nextBeatTime < now + 0.22) {
      const idx = beatStep % rockPattern.length;
      const step = rockPattern[idx];
      // Driving rock bassline
      tone(step.bass, nextBeatTime, 0.17, 'triangle', 0.14 * drive);
      // Electric power-chord fifths (root + 5th)
      if (step.chord > 0) {
        tone(step.chord, nextBeatTime, 0.18, 'square', 0.085 * drive);
        tone(step.chord * 1.498, nextBeatTime, 0.18, 'triangle', 0.09 * drive);
        if (energy > 0.62) tone(step.chord * 1.25, nextBeatTime, 0.14, 'triangle', 0.035 + energy * 0.03);
      }
      // Melodic bridge arpeggio & turnaround lead fill notes
      if (step.lead > 0) {
        tone(step.lead, nextBeatTime, 0.15, 'triangle', 0.095 * drive);
      }
      // Punchy kick on 0, 4, 8, 12; snare on 2, 6, 10, 14; tom/snare drum fill at end of bar 4
      if (step.fill) {
        const tomFreq = 380 - (step.stepInBar - 10) * 42;
        tone(tomFreq, nextBeatTime, 0.09, 'triangle', 0.12 * drive);
        tone(tomFreq * 0.6, nextBeatTime, 0.08, 'sine', 0.11 * drive);
      }
      // Drums driven by pattern flags (kickOn/snareOn/hatOn vary per seed)
      if (step.kickOn) {
        // Punchy kick: low sine with quick decay, louder
        tone(60, nextBeatTime, 0.12, 'sine', 0.22 * drive);
        if (energy > 0.7) tone(45, nextBeatTime + 0.03, 0.08, 'sine', 0.12 * drive);
      }
      if (step.snareOn) {
        // Snare: noise burst + short tone snap
        noiseBurst(nextBeatTime, 0.1, 0.14 * drive);
        tone(200, nextBeatTime, 0.05, 'square', 0.09 * drive);
      }
      if (step.hatOn) {
        // Hi-hat: short noise tick, audible volume
        noiseBurst(nextBeatTime, 0.035, 0.06 + energy * 0.04);
      }
      nextBeatTime += beatDuration;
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
    if (paused) return;
    if (ctx.state === 'suspended') Promise.resolve(ctx.resume()).catch(console.warn);
    const s = Number.isFinite(speed) ? speed : 0;
    lastSpeed = s;
    const now = ctx.currentTime;

    if (showcase) {
      // Silence the engine during showcase; play a slow theme song instead.
      if (engineGain) engineGain.gain.setTargetAtTime(0, now, 0.05);
      playSlowTheme(now);
      return;
    }

    // gentle pitch tied to speed; monotonic
    oscA.frequency.setTargetAtTime(46 + s * 1.2, now, 0.12);
    oscB.frequency.setTargetAtTime(92 + s * 2.4, now, 0.12);
    engineFilter.frequency.setTargetAtTime(FILTER_BASE + s * FILTER_SPAN, now, 0.15);
    stepRockTrack(now);
  }

  const SLOW_THEME_NOTES = [
    130.81, 164.81, 196.00, 220.00, 246.94, 261.63, 293.66, 329.63,
  ]; // C3..E4 pentatonic-ish slow melody

  function playSlowTheme(now) {
    if (!ctx || !master || muted) return;
    if (slowThemeNextTime < now - 0.5) slowThemeNextTime = now;
    const beatDuration = 51.5; // slow, relaxed pace
    while (slowThemeNextTime < now + 0.5) {
      const note = SLOW_THEME_NOTES[slowThemeStep % SLOW_THEME_NOTES.length];
      tone(note, slowThemeNextTime, 0.9, 'sine', 0.07);
      slowThemeNextTime += beatDuration;
      slowThemeStep++;
    }
  }

  function setShowcase(enable) {
    showcase = !!enable;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (showcase) {
      if (engineGain) engineGain.gain.setTargetAtTime(0, now, 0.1);
      slowThemeNextTime = now + 0.5;
      slowThemeStep = 0;
    } else {
      if (engineGain) engineGain.gain.setTargetAtTime(ENGINE_GAIN, now, 0.1);
    }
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

  /** Play a short burst of filtered white noise (for snare/hi-hat). */
  function noiseBurst(when, duration, volume) {
    if (!ctx || !master || !noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 3000;
    const gain = ctx.createGain();
    const v = Math.min(volume, 0.18);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(v, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    noise.start(when);
    noise.stop(when + duration + 0.05);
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

  function setPaused(v) {
    paused = !!v;
    if (!ctx || !running) return;
    const now = ctx.currentTime;
    if (paused) {
      if (engineGain) engineGain.gain.setTargetAtTime(0, now, 0.05);
      Promise.resolve(ctx.suspend()).catch(console.warn);
    } else {
      Promise.resolve(ctx.resume()).catch(console.warn);
      if (engineGain && !showcase) engineGain.gain.setTargetAtTime(ENGINE_GAIN, now, 0.1);
    }
  }

  function reset() {
    if (!ctx || !running) return;
    const now = ctx.currentTime;
    engineGain.gain.cancelScheduledValues(now);
    engineGain.gain.setTargetAtTime(ENGINE_GAIN, now, 0.1);
  }

  return {
    ensure, start, update, chime, whoosh, sparkle, cheer, horn, boing,
    toggleMute, setMuted, setPaused, reset, setSeed, setShowcase,
    get muted() { return muted; },
    get available() { return available; },
    get running() { return running; },
    get tempo() { return rockBeatDuration(lastSpeed); },
    get intensity() { return rockIntensity(lastSpeed); },
  };
}
