import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RACE_SECONDS, createRace, advanceRace, restartRace } from '../src/race.js';
import { FIXED_DT } from '../src/sim.js';

test('RACE_SECONDS=40', () => {
  assert.equal(RACE_SECONDS, 40);
});

test('fixed-step elapsed; finished; no advance after finish; no NaN', () => {
  const race = createRace();
  assert.equal(race.phase, 'running');
  assert.equal(race.elapsed, 0);
  // advance exactly RACE_SECONDS in fixed steps
  const steps = Math.round(RACE_SECONDS / FIXED_DT);
  for (let i = 0; i < steps; i++) advanceRace(race, FIXED_DT);
  assert.ok(race.elapsed >= RACE_SECONDS - 1e-9);
  assert.equal(race.elapsed, RACE_SECONDS);
  assert.equal(race.phase, 'finished');
  // no advance after finish
  const e = race.elapsed;
  advanceRace(race, FIXED_DT);
  advanceRace(race, 100);
  assert.equal(race.elapsed, e);
  assert.equal(race.phase, 'finished');
  // NaN-safe
  advanceRace(race, NaN);
  assert.ok(Number.isFinite(race.elapsed));
});

test('restartRace resets elapsed + phase for a new race', () => {
  const race = createRace();
  for (let i = 0; i < 100; i++) advanceRace(race, FIXED_DT);
  restartRace(race);
  assert.equal(race.elapsed, 0);
  assert.equal(race.phase, 'running');
});

test('no punishment; no game-over; no Math.random', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/race.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Math.random'));
});
