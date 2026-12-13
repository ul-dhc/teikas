import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canStepBack, markFirstEntry } from '../src/lib/back-link.js';
import { compactCode } from './compact.js';

const origin = 'https://dhc.lu.lv';
const referrer = `${origin}/teikas/dati/`;
const entry = (length, state = null) => ({
  length,
  state,
  replaceState(next) {
    this.state = next;
  },
});

test('the first entry of a new tab opens the list, also after the visitor has moved on and come back', () => {
  const history = entry(1);
  markFirstEntry(history);
  assert.equal(canStepBack(referrer, origin, history.state), false);
  history.length = 2;
  markFirstEntry(history);
  assert.equal(canStepBack(referrer, origin, history.state), false);
});

test('a page reached from another page of this site steps back through history', () => {
  const history = entry(2);
  markFirstEntry(history);
  assert.equal(history.state, null);
  assert.equal(canStepBack(referrer, origin, history.state), true);
});

test('visits from elsewhere or without a referrer open the list', () => {
  for (const source of ['', 'https://www.google.com/'])
    assert.equal(canStepBack(source, origin, null), false);
});

test('the text page keeps the history state when it rewrites its address', () => {
  assert.doesNotMatch(
    compactCode(readFileSync('src/pages/teksti/[id].astro', 'utf8')),
    /replaceState\(null/,
  );
});
