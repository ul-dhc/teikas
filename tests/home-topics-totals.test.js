import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The counts on the topic tiles of the home page (teikas, pierakstītāji, teicēji) were hidden until
// the tile was hovered, so the tiles looked empty. They are shown all the time now.
const css = readFileSync('src/styles/home-topics.css', 'utf8');

test('the counts on the topic tiles are not hidden until hover', () => {
  const rules = [...css.matchAll(/([^{}]*\.topic-totals[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length >= 4, 'the rules for the counts must be found');
  for (const [, selector, body] of rules) {
    assert.ok(!/opacity:\s*0\s*;/.test(body), `${selector.trim()} must not hide the counts`);
    assert.ok(!/visibility:\s*hidden/.test(body), `${selector.trim()} must not hide the counts`);
  }
});

test('the counts of a row of tiles line up at the bottom of the tiles', () => {
  const totals = css.match(/\n\.topic-totals \{([^}]*)\}/);
  assert.ok(totals);
  assert.match(totals[1], /align-self:\s*end/);
});
