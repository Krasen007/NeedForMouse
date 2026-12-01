import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');

test('minimal icon UI: #go big Play, no kicker/sentence hints/sub', () => {
  assert.ok(html.includes('id="go"'));
  assert.ok(html.includes('aria-label="Play"'));
  assert.ok(!html.includes('kicker'), 'no kicker');
  assert.ok(!html.includes('class="hint"'), 'no hint sentence');
  assert.ok(!html.includes('class="sub"'), 'no sub text');
  assert.ok(!/Move the mouse/i.test(html), 'no instruction sentence');
  assert.ok(!html.includes('GO!'), 'not text-heavy GO!');
});

test('#mute #count #restart #end mode/customization present + aria', () => {
  assert.ok(html.includes('id="mute"'));
  assert.ok(html.includes('aria-label="Turn sound off"'));
  assert.ok(html.includes('id="fullscreen"'));
  assert.ok(html.includes('aria-label="Go fullscreen"'));
  assert.ok(html.includes('id="lock"'));
  assert.ok(html.includes('aria-label="Lock mouse"'));
  assert.ok(html.includes('id="count"'));
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes('id="restart"'));
  assert.ok(html.includes('aria-label="Play again"'));
  assert.ok(html.includes('id="end"'));
  assert.ok(html.includes('id="total"'));
  assert.ok(html.includes('star-icon'));
  assert.ok(html.includes('id="mode-sun"'));
  assert.ok(html.includes('id="mode-moon"'));
  assert.ok(html.includes('id="paint-btn"'));
  assert.ok(html.includes('id="hat-btn"'));
  assert.ok(html.includes('id="horn-btn"'));
});

test('start countdown overlay is present and accessible', () => {
  assert.ok(html.includes('id="race-countdown"'));
  assert.ok(html.includes('id="race-countdown-value"'));
  assert.ok(html.includes('aria-live="assertive"'));
  assert.ok(css.includes('.race-countdown'));
  assert.ok(css.includes('@keyframes countdown-pop'));
});

test('no text instructions needed; no game-over; happy finish', () => {
  assert.ok(!/game over/i.test(html));
  assert.ok(!/game over/i.test(css));
  // no readable instruction paragraphs inside start
  assert.ok(!html.includes('the car drives itself'));
});

test('touch-action none + bright background + hide cursor on leave', () => {
  assert.ok(css.includes('touch-action: none'));
  assert.ok(!css.includes('background:#141338'));
  assert.ok(css.includes('body:not(.has-pointer) #cursor') || css.includes('opacity: 0'));
  assert.ok(css.includes('.hud-btn.active'));
  assert.ok(css.includes('body.mouse-locked'));
});
