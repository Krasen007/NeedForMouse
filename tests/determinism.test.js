import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const srcDir = new URL('../src/', import.meta.url);

test('simulation and scenery source never calls Math.random', async () => {
  const files = (await readdir(srcDir)).filter((name) => name.endsWith('.js'));
  assert.ok(files.length > 0, 'src contains JavaScript modules');
  for (const file of files) {
    const source = await readFile(new URL(file, srcDir), 'utf8');
    assert.doesNotMatch(source, /Math\.random\s*\(/, `${file} must stay deterministic`);
  }
});
