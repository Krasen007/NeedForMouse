import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createFreshMapSeed } from '../src/map-seed.js';

const srcDir = new URL('../src/', import.meta.url);

test('simulation and scenery source never calls Math.random', async () => {
  const files = (await readdir(srcDir)).filter((name) => name.endsWith('.js'));
  assert.ok(files.length > 0, 'src contains JavaScript modules');
  for (const file of files) {
    const source = await readFile(new URL(file, srcDir), 'utf8');
    assert.doesNotMatch(source, /Math\.random\s*\(/, `${file} must stay deterministic`);
  }
});

test('clock-based map seeds are injectable and isolated from simulation modules', async () => {
  assert.equal(createFreshMapSeed(123456), 23457);
  assert.equal(createFreshMapSeed(123456), 23457);
  const files = (await readdir(srcDir)).filter((name) => name.endsWith('.js') && name !== 'map-seed.js');
  for (const file of files) {
    const source = await readFile(new URL(file, srcDir), 'utf8');
    assert.doesNotMatch(source, /\bDate\.now\s*\(/, `${file} must not read the wall clock`);
  }
});
