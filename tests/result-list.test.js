import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canStepBack } from '../src/lib/back-link.js';
import { compactCode } from './compact.js';
import {
  followResults,
  openedFromResults,
  readResults,
  storeResults,
} from '../src/lib/result-list.js';

const memory = () => {
  const entries = {};
  return {
    getItem: (key) => entries[key] ?? null,
    setItem: (key, value) => {
      entries[key] = value;
    },
  };
};
const visit = (state) => {
  globalThis.history = {
    state,
    replaceState(next) {
      this.state = next;
    },
  };
};
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: memory() });
const rows = [
  { id: '1', titleLv: 'a', titleDe: 'b', place: 'x' },
  { id: '2', titleLv: 'c', titleDe: 'd' },
];

test('the back link goes back only within this site and only when there is a previous page', () => {
  const from = (first, referrer) =>
    canStepBack(referrer, 'https://dhc.lu.lv', first ? { firstInTab: true } : null, '/teikas/');
  assert.equal(from(false, 'https://dhc.lu.lv/teikas/teksti/'), true);
  assert.equal(from(true, 'https://dhc.lu.lv/teikas/teksti/'), false);
  for (const referrer of [
    '',
    'https://dhc.lu.lv/cits/',
    'https://dhc.lu.lv.example.org/teikas/',
    'https://example.org/teikas/',
  ])
    assert.equal(from(false, referrer), false, referrer);
});
test('a text follows the results only when it was opened from them, also after a reload', () => {
  storeResults(rows, true);
  followResults('1');
  visit(null);
  assert.equal(openedFromResults('1'), true);
  assert.deepEqual(readResults(), [
    { id: '1', titleLv: 'a', titleDe: 'b' },
    { id: '2', titleLv: 'c', titleDe: 'd' },
  ]);
  const entry = history.state;
  visit(null);
  assert.equal(openedFromResults('1'), false, 'the same text opened from the map');
  visit(entry);
  assert.equal(openedFromResults('1'), true, 'reloaded or returned to');
});
test('opening another text cancels the mark, and an unordered list is not followed', () => {
  followResults('1');
  visit(null);
  assert.equal(openedFromResults('2'), false);
  visit(null);
  assert.equal(openedFromResults('1'), false);
  storeResults(rows, false);
  assert.deepEqual(readResults(), []);
});
test('the list keeps its state in the history entry and its page when pins are unchanged', () => {
  const source = compactCode(readFileSync('src/pages/teksti/index.astro', 'utf8'));
  assert.match(source, /listState=history\.state\?\.textList/);
  assert.match(source, /if\(listState\)restoreList\(listState\)/);
  const reload = source.match(/constreloadPins=\(\)=>\{.*?render\(\);\};/)[0];
  assert.doesNotMatch(reload, /page=1/);
  assert.match(reload, /return;pins\.clear/);
});
