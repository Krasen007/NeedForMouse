import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');

function assertOneElement(id) {
  const matches = [...html.matchAll(new RegExp(`\\bid="${id}"`, 'g'))];
  assert.equal(matches.length, 1, `#${id} appears exactly once`);
}

function buttonTag(id) {
  const match = html.match(new RegExp(`<button\\b[^>]*\\bid="${id}"[^>]*>`));
  assert.ok(match, `#${id} is a button`);
  return match[0];
}

test('required game controls exist once and remain accessible buttons', () => {
  for (const id of [
    'go', 'mute', 'fullscreen', 'lock', 'restart', 'mode-sun', 'mode-moon',
    'paint-btn', 'hat-btn', 'horn-btn', 'exit-btn', 'next-map-btn', 'play-again-btn',
  ]) {
    assertOneElement(id);
    assert.match(buttonTag(id), /\baria-label="/, `#${id} has an accessible name`);
  }
  assert.match(buttonTag('go'), /aria-label="Play"/);
  assert.match(buttonTag('mute'), /aria-label="Turn sound off"/);
});

test('HUD, lap showcase, and finish state expose their required targets', () => {
  for (const id of [
    'game', 'hud', 'count', 'score', 'lap-num', 'nfs-pos', 'nfs-standings',
    'nfs-time', 'nfs-lap', 'nfs-progress', 'minimap-canvas', 'tacho-canvas',
    'cursor', 'start', 'end', 'total', 'restart', 'paint-picker', 'custom-picker',
    'race-countdown', 'race-countdown-value', 'stage-menu', 'stage-title',
    'garage-swatches', 'garage-variants', 'garage-custom', 'next-map-label',
    'thank-you', 'home-btn',
  ]) assertOneElement(id);

  assert.match(html, /id="race-countdown"[^>]*aria-live="assertive"/);
  assert.match(html, /id="stage-menu"[^>]*role="dialog"/);
});

test('touch input and cursor behavior remain styled', () => {
  assert.match(css, /touch-action:\s*none/);
  assert.match(css, /body:not\(\.has-pointer\) #cursor/);
  assert.match(css, /body\.mouse-locked #cursor/);
  assert.match(css, /\.hud-btn\.active/);
});

test('heat badge consolidates lap progress with five flames', () => {
  assertOneElement('nfs-heat');
  assert.equal([...html.matchAll(/class="heat-flame"/g)].length, 5);
  assert.doesNotMatch(html, /\bid="lap-badge"/);
  assert.match(css, /#nfs-heat/);
  assert.match(css, /\.heat-flame\.is-active/);
  assert.match(css, /@keyframes heat-pulse/);
});
