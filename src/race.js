/**
 * Race timer + happy finish. Fixed-step elapsed; stops advancing at
 * RACE_SECONDS; no punishment; no game-over; restartRace resets for a new
 * race. No NaN.
 */
export const RACE_SECONDS = 40;

export function createRace() {
  return {
    elapsed: 0,
    phase: 'running', // 'running' | 'finished'
    seconds: RACE_SECONDS,
  };
}

/** Advance by one fixed step; stops at RACE_SECONDS; no advance after finish. */
export function advanceRace(race, dt) {
  if (race.phase === 'finished') return race;
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
  race.elapsed += d;
  if (race.elapsed >= RACE_SECONDS - 1e-9) {
    race.elapsed = RACE_SECONDS;
    race.phase = 'finished';
  }
  return race;
}

export function restartRace(race) {
  race.elapsed = 0;
  race.phase = 'running';
  return race;
}
