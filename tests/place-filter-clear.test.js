import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// "Unknown places" is a checkbox outside the option list; the select and clear buttons have to include it.
const source = readFileSync(new URL('../src/pages/teksti/index.astro', import.meta.url), 'utf8');

test('select all and clear all in the place filter also set "include unknown places"', () => {
  assert.match(source, /input\.checked=selectAll\);if\(type==='place'\)includeUnknownPlace\.checked=selectAll;/);
});
