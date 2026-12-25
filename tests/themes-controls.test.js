// The themes page (temas/): the search field, the sort list and the buttons that expand and
// collapse the cards stand in one row and line up in its middle. The label of the search field
// is above that row: inside it, the label made the field's block taller than the other
// controls, and they sat higher than the field. Run `npm run build` first, like the other
// tests that read the built site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = readFileSync(
  fileURLToPath(new URL('../build/temas/index.html', import.meta.url)),
  'utf8',
);
const start = page.indexOf('<div class="themes-controls"');
const row = page.slice(start, page.indexOf('<p class="themes-text-search"'));
const before = page.slice(0, start);

test('the controls row holds the search field, the sort list and the expand buttons', () => {
  assert.ok(start > 0, 'no .themes-controls row found');
  assert.match(row, /<input[^>]*data-theme-search/);
  assert.match(row, /<select[^>]*data-theme-sort/);
  assert.match(row, /data-expand-all/);
  assert.match(row, /data-collapse-all/);
});

test('the label of the search field is above the row, not inside it', () => {
  assert.doesNotMatch(row, /themes-search-label/, 'the label is inside the row again');
  assert.match(before, /<label class="themes-search-label"[^>]*for="theme-search"/);
});

test('the label names the search field', () => {
  const id = row.match(/<input[^>]*\sid="([^"]+)"[^>]*data-theme-search/)?.[1];
  assert.equal(id, 'theme-search');
  assert.equal(page.split(`id="${id}"`).length - 1, 1, 'the id of the search field is not unique');
  assert.match(before, new RegExp(`<label[^>]*for="${id}"`));
});
