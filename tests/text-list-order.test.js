import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactCode } from './compact.js';

// The list of tales has to open in the same order every time, and both views need the control that says so.
const html = readFileSync(new URL('../build/teksti/index.html', import.meta.url), 'utf8');
const source = compactCode(
  readFileSync(new URL('../src/pages/teksti/index.astro', import.meta.url), 'utf8'),
);

test('the sort menu is available from the start and shows ordering by ID', () => {
  assert.match(html, /<div class="card-sort">/);
  assert.doesNotMatch(source, /cardSortWrap/, 'switching views must not hide the sort menu');
  assert.match(html, /<option value="id" selected[^>]*>/);
  assert.match(html, /data-sort-value="id" aria-pressed="true"/);
  assert.equal(html.match(/data-sort-value="[a-z]+" aria-pressed="true"/g).length, 1);
  assert.match(html, /<span data-sort-label[^>]*>Pēc ID<\/span>/);
});

test('the script starts with the same order the menu shows', () => {
  assert.match(source, /sortKey='id',sortDirection=1/);
});

test('the browser may not restore an old choice that the list does not follow', () => {
  assert.match(html, /<select[^>]*data-card-sort[^>]*autocomplete="off"/);
});

test('a column heading keeps the sort menu in step', () => {
  assert.match(
    source,
    /sortKey=k;cardSort\.value=k;page=1;updateSortState\(\);syncCustomSort\(\);render\(\)/,
  );
});
