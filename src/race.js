/**
 * Race timer + happy finish. Ends when the player completes TARGET_LAPS (1 lap)
 * or when RACE_SECONDS elapses as a safety cap. Fixed-step elapsed; no
 * punishment; no game-over; restartRace resets for a new race. No NaN.
 */
export const RACE_SECONDS = 40;
export const TARGET_LAPS = 1;

export function createRace({ targetLaps = TARGET_LAPS, seconds = RACE_SECONDS } = {}) {
  const laps = Number.isFinite(targetLaps) && targetLaps > 0 ? targetLaps : TARGET_LAPS;
  const sec = Number.isFinite(seconds) && seconds > 0 ? seconds : RACE_SECONDS;
  return {
    elapsed: 0,
    phase: 'running', // 'running' | 'finished'
    seconds: sec,
    targetLaps: laps,
    laps: 0,
    lastS: 0,
  };
}

/** Advance by one fixed step; stops at finish; no advance after finish. */
export function advanceRace(race, dt, { lapNow = null } = {}) {
  if (race.phase === 'finished') return race;
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
  race.elapsed += d;
  if (Number.isFinite(lapNow)) race.laps = Math.max(race.laps, lapNow);
  if (race.elapsed >= race.seconds - 1e-9) {
    race.elapsed = race.seconds;
  }
  if (race.laps >= race.targetLaps || race.elapsed >= race.seconds - 1e-9) {
    race.phase = 'finished';
  }
  return race;
}

export function restartRace(race) {
  race.elapsed = 0;
  race.phase = 'running';
  race.laps = 0;
  race.lastS = 0;
  return race;
}
