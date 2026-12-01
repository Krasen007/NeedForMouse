/**
 * Pre-race countdown. Pure: the caller advances it with real render time and
 * uses `isCountdownBlocking` to hold the player, racers and traffic until GO.
 * The label is 3/2/1 while armed, then a short GO flash; no NaN.
 */
export const COUNTDOWN_SECONDS = 3;
export const GO_FLASH_SECONDS = 0.8;

function safeSeconds(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function createCountdown(seconds = COUNTDOWN_SECONDS) {
  return {
    total: safeSeconds(seconds, COUNTDOWN_SECONDS),
    remaining: 0,
    active: false,
    go: 0,
  };
}

export function armCountdown(countdown, seconds = countdown?.total) {
  if (!countdown) return null;
  countdown.total = safeSeconds(seconds, COUNTDOWN_SECONDS);
  countdown.remaining = countdown.total;
  countdown.active = true;
  countdown.go = 0;
  return countdown;
}

export function resetCountdown(countdown) {
  if (!countdown) return null;
  countdown.remaining = 0;
  countdown.active = false;
  countdown.go = 0;
  return countdown;
}

export function advanceCountdown(countdown, dt) {
  if (!countdown) return null;
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0;

  if (countdown.go > 0) countdown.go = Math.max(0, countdown.go - d);
  if (!countdown.active) return countdown;

  countdown.remaining = Math.max(0, countdown.remaining - d);
  if (countdown.remaining <= 1e-9) {
    countdown.remaining = 0;
    countdown.active = false;
    countdown.go = GO_FLASH_SECONDS;
  }
  return countdown;
}

export function isCountdownBlocking(countdown) {
  return !!(countdown && countdown.active);
}

export function countdownLabel(countdown) {
  if (!countdown) return '';
  if (countdown.active) {
    const number = Math.max(1, Math.ceil(countdown.remaining - 1e-9));
    return String(Math.min(countdown.total, number));
  }
  return countdown.go > 0 ? 'GO' : '';
}
