import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { COLORS, CHECKPOINT_COLORS, HUD_COLORS } from '../src/palette.js';
import { ROAD_COLORS } from '../src/road.js';

const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('road palette keeps its exact day and dusk values', () => {
  assert.deepEqual(ROAD_COLORS, {
    asphalt: 0x353947,
    edge: 0x00e5ff,
    dash: 0xfff4d6,
    centerLine: 0xffc23d,
    shoulder: 0xf4f8ff,
    curb: 0x8a94a6,
    duskAsphalt: 0x262d42,
    duskEdge: 0x7ef3ff,
    duskDash: 0xfff0cc,
    duskCenterLine: 0xffd166,
    duskShoulder: 0xdff2ff,
    duskCurb: 0x39465c,
  });
});

test('CSS theme tokens match the shared JavaScript palette', () => {
  const root = css.match(/:root\s*\{([^}]+)\}/)?.[1];
  assert.ok(root, 'stylesheet root token block exists');
  const cssNames = {
    ink: 'ink',
    hot: 'hot',
    lime: 'lime',
    cyan: 'cyan',
    sun: 'sun',
    paper: 'paper',
    white: 'white',
    dayBackground: 'day-background',
    duskBackground: 'dusk-background',
    cyanHighlight: 'cyan-highlight',
    starGold: 'star-gold',
    limeShadow: 'lime-shadow',
    paintGold: 'paint-gold',
    stickerGold: 'sticker-gold',
    sunIcon: 'sun-icon',
    moonIcon: 'moon-icon',
    hatHeart: 'hat-heart',
    hatFlower: 'hat-flower',
  };
  for (const [name, cssName] of Object.entries(cssNames)) {
    const match = root.match(new RegExp(`--${cssName}:\\s*(#[\\da-f]{6});`, 'i'));
    assert.ok(match, `CSS token --${cssName} exists`);
    assert.equal(match[1].toLowerCase(), COLORS[name], `CSS token --${cssName} matches COLORS.${name}`);
  }

  const themeColor = html.match(/<meta name="theme-color" content="([^"]+)"/)?.[1];
  assert.equal(themeColor, COLORS.dayBackground);
});

test('canvas palettes share the CSS brand colors', () => {
  assert.equal(CHECKPOINT_COLORS.neon, COLORS.cyan);
  assert.equal(CHECKPOINT_COLORS.flash, COLORS.lime);
  assert.equal(HUD_COLORS.routeCasing, 'rgba(0, 0, 0, 0.7)');
  assert.ok(css.includes('var(--cyan)'));
  assert.ok(css.includes('var(--lime)'));
});
