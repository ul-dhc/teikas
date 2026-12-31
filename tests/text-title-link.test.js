import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactCode } from './compact.js';

// A title that looks like a link has to open the tale; the rest of the card still expands the excerpt.
const source = compactCode(
  readFileSync(new URL('../src/pages/teksti/index.astro', import.meta.url), 'utf8'),
);

test('a click on a tale title is left to the browser', () => {
  assert.match(source, /target\.closest\('\[data-pin\],\[data-title-link\],[^']*'\)\)return;/);
  // Selecting text inside the card does not fold it either.
  assert.match(
    source,
    /!selection\.isCollapsed&&card\.contains\(selection\.anchorNode\)\)return;activate\(\)/,
  );
  assert.doesNotMatch(source, /data-title-link\]'\)\)event\.preventDefault/);
});
