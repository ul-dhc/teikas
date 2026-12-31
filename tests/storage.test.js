import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readStored, readStoredIds, readStoredTextMode, writeStored } from '../src/lib/storage.js';
import { compactCode } from './compact.js';

const blocked = {
  configurable: true,
  get() {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  },
};
const use = (area, value) =>
  Object.defineProperty(globalThis, area, value ? { configurable: true, value } : blocked);
const memory = (entries = {}, full = false) => ({
  getItem: (key) => entries[key] ?? null,
  setItem(key, value) {
    if (full) throw new DOMException('full', 'QuotaExceededError');
    entries[key] = value;
  },
});
test('blocked storage gives the defaults and reports that nothing was stored', () => {
  for (const area of ['localStorage', 'sessionStorage']) {
    use(area);
    assert.equal(readStored('x', 'list', area), 'list');
    assert.equal(writeStored('x', '1', area), false);
  }
  assert.deepEqual([...readStoredIds('teikas-pins')], []);
  assert.equal(readStoredTextMode('x'), 'parallel');
});
test('a full quota keeps stored values readable and never throws', () => {
  use('localStorage', memory({ x: 'grid' }, true));
  assert.equal(readStored('x', 'list'), 'grid');
  assert.equal(writeStored('x', 'list'), false);
});
test('working storage keeps values, and damaged values count as missing', () => {
  const entries = {};
  use('localStorage', memory(entries));
  assert.equal(writeStored('teikas-pins', '["130101001"]'), true);
  assert.deepEqual([...readStoredIds('teikas-pins')], ['130101001']);
  for (const value of ['5', '{"a":1}', 'null', 'not json', '"130101001"']) {
    entries['teikas-pins'] = value;
    assert.deepEqual([...readStoredIds('teikas-pins')], [], value);
  }
  for (const [value, mode] of [
    ['de', 'de'],
    ['lv', 'lv'],
    ['parallel', 'parallel'],
    ['fr', 'parallel'],
  ]) {
    entries.mode = value;
    assert.equal(readStoredTextMode('mode'), mode);
  }
});
test('no page script touches storage outside a try block', () => {
  for (const file of readdirSync('src', { recursive: true }).filter(
    (name) =>
      /\.(ts|js|astro)$/.test(name) && !name.endsWith('map-page.ts') && name !== 'lib/storage.js',
  )) {
    const source = compactCode(readFileSync('src/' + file, 'utf8'));
    for (const { index } of source.matchAll(/(?<!['"])(?:local|session)Storage\b/g)) {
      const before = source.slice(Math.max(0, index - 1200), index),
        opened = before.lastIndexOf('try{');
      assert.ok(
        opened >= 0 && !before.slice(opened).includes('catch'),
        `${file}: ${source.slice(index - 60, index + 50)}`,
      );
    }
  }
});
