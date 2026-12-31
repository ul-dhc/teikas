// A selector list that mixes a browser-prefixed pseudo-element (::-webkit-slider-thumb,
// ::-moz-range-thumb ...) with any other selector is invalid for every browser: each one drops the
// whole rule because it does not know the other's pseudo-element. Such rules must be written one
// per selector. The CSS minifier used to split them silently; newer versions keep the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(css|astro)$/.test(name) ? [path] : [];
  });

const vendorOf = (selector) => selector.match(/::?-(webkit|moz|ms|o)-[a-z-]+/)?.[1] ?? null;

// Selector lists (text before a "{") that hold a prefixed pseudo-element next to a selector of
// another browser or an unprefixed one. A list of selectors from one browser is valid there.
const mixedLists = (source) => {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );
  return [...withoutComments.matchAll(/([^{}@;]+)\{/g)]
    .map((match) => match[1].split(',').map((part) => part.trim()))
    .filter((parts) => {
      const vendors = new Set(parts.map(vendorOf));
      return vendors.size > 1 && [...vendors].some(Boolean);
    });
};

test('the source has no selector list that mixes a prefixed pseudo-element with another selector', () => {
  const found = files('src').flatMap((file) =>
    mixedLists(readFileSync(file, 'utf8')).map((parts) => `${file}: ${parts.join(' , ')}`),
  );
  assert.deepEqual(found, []);
});

test('the detector finds a mixed list and accepts separate rules', () => {
  const mixed = 'a::-webkit-slider-thumb,\na::-moz-range-thumb { color: red; }';
  const separate = 'a::-webkit-slider-thumb { color: red; }\na::-moz-range-thumb { color: red; }';
  const oneBrowser = 'a::-webkit-inner-spin-button,\na::-webkit-outer-spin-button { margin: 0; }';
  assert.equal(mixedLists(mixed).length, 1);
  assert.equal(mixedLists(separate).length, 0);
  assert.equal(mixedLists(oneBrowser).length, 0);
});
