/**
 * Tiny WebAudio sound kit: a soft engine drone whose pitch follows the car,
 * plus a happy three-note chime when a star is collected. No assets.
 */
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

  function ensure() {
    if (!available) return false;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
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
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 220;
    engineFilter.Q.value = 2.2;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 50;

    oscB = ctx.createOscillator();
    oscB.type = 'triangle';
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
    engineGain.gain.cancelScheduledValues(now);
    engineGain.gain.setTargetAtTime(0.055, now, 0.6);
  }

  function update(speed) {
    if (!ctx || !running) return;
    const now = ctx.currentTime;
    oscA.frequency.setTargetAtTime(46 + speed * 1.2, now, 0.12);
    oscB.frequency.setTargetAtTime(92 + speed * 2.4, now, 0.12);
    engineFilter.frequency.setTargetAtTime(200 + speed * 9, now, 0.15);
  }

  function tone(frequency, when, duration, type = 'triangle', volume = 0.14) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + duration + 0.05);
  }

  function chime() {
    if (!ctx || !running || muted) return;
    const now = ctx.currentTime + 0.01;
    tone(1046.5, now, 0.32);
    tone(1318.5, now + 0.07, 0.32);
    tone(1568, now + 0.14, 0.45);
    tone(2093, now + 0.14, 0.28, 'sine', 0.07);
  }

  function toggleMute() {
    muted = !muted;
    if (ctx && master) {
      master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function setPaused(paused) {
    if (!ctx || !running) return;
    if (paused) ctx.suspend();
    else ctx.resume();
  }

  return { ensure, start, update, chime, toggleMute, setPaused };
}
