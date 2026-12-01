import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  COUNTDOWN_SECONDS, GO_FLASH_SECONDS, createCountdown, armCountdown, resetCountdown,
  advanceCountdown, isCountdownBlocking, countdownLabel,
} from '../src/countdown.js';

test('countdown constants and initial idle state', () => {
  assert.equal(COUNTDOWN_SECONDS, 3);
  assert.equal(GO_FLASH_SECONDS, 0.8);
  const c = createCountdown();
  assert.equal(countdownLabel(c), '');
  assert.equal(isCountdownBlocking(c), false);
  assert.equal(c.remaining, 0);
  assert.equal(c.go, 0);
});

test('3-2-1-GO labels, blocking ends at GO, then flash clears', () => {
  const c = createCountdown();
  armCountdown(c);
  assert.equal(countdownLabel(c), '3');
  assert.equal(isCountdownBlocking(c), true);

  advanceCountdown(c, 1);
  assert.equal(countdownLabel(c), '2');
  advanceCountdown(c, 1);
  assert.equal(countdownLabel(c), '1');
  advanceCountdown(c, 0.99);
  assert.equal(countdownLabel(c), '1');

  advanceCountdown(c, 0.02);
  assert.equal(countdownLabel(c), 'GO');
  assert.equal(isCountdownBlocking(c), false);

  advanceCountdown(c, GO_FLASH_SECONDS - 0.01);
  assert.equal(countdownLabel(c), 'GO');
  advanceCountdown(c, 0.02);
  assert.equal(countdownLabel(c), '');
});

test('NaN, negative and missing seconds are safe', () => {
  const c = createCountdown(NaN);
  assert.equal(c.total, COUNTDOWN_SECONDS);
  armCountdown(c, -5);
  assert.equal(c.total, COUNTDOWN_SECONDS);
  advanceCountdown(c, NaN);
  advanceCountdown(c, -1);
  assert.equal(countdownLabel(c), '3');
  assert.ok(Number.isFinite(c.remaining));
  assert.equal(advanceCountdown(null, 1), null);
  assert.equal(countdownLabel(null), '');
  assert.equal(isCountdownBlocking(null), false);
});

test('reset clears both countdown and GO flash; re-arm restarts at 3', () => {
  const c = createCountdown();
  armCountdown(c);
  advanceCountdown(c, 4);
  assert.equal(countdownLabel(c), 'GO');
  resetCountdown(c);
  assert.equal(countdownLabel(c), '');
  assert.equal(isCountdownBlocking(c), false);
  armCountdown(c);
  assert.equal(countdownLabel(c), '3');
});
