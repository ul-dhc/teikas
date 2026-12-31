import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactCode } from './compact.js';

// "Unknown places" is a checkbox outside the option list; the select and clear buttons have to include it.
const source = compactCode(
  readFileSync(new URL('../src/pages/teksti/index.astro', import.meta.url), 'utf8'),
);

test('select all and clear all in the place filter also set "include unknown places"', () => {
  assert.match(
    source,
    /input\.checked=selectAll\)+;if\(type==='place'\)includeUnknownPlace\.checked=selectAll;/,
  );
});

const map = compactCode(readFileSync(new URL('../src/map/main.ts', import.meta.url), 'utf8'));

test('the map place filter buttons set the same checkbox', () => {
  assert.match(map, /if\(key==='place'\)includeUnknownPlace\.checked=selectAll;/);
});
