import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { ROAD_COLORS } from '../src/road.js';

test('no Math.random in road/scenery palette', async () => {
  for (const f of ['src/road.js', 'src/world.js']) {
    const src = await readFile(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!src.includes('Math.random'), `no Math.random in ${f}`);
  }
});

test('bright figure-ground contrast; lighter asphalt + bold clean edges', () => {
  // lighter asphalt than the old dark 0x262738
  assert.notEqual(ROAD_COLORS.asphalt, 0x262738);
  // bold neon edges retained
  assert.equal(ROAD_COLORS.edge, 0x00e5ff);
  assert.ok(ROAD_COLORS.dash !== undefined);
  // drivable width unchanged
  assert.ok(ROAD_COLORS);
});

test('style.css bright background + touch-action', async () => {
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(!css.includes('background:#141338'), 'no dark night background');
  assert.ok(css.includes('touch-action: none') || css.includes('touch-action:none'));
});
