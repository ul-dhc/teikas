import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Tests for the topic tiles of the home page.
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

// On the light theme the tiles almost merged with the page: their fill used --mist, which is defined
// in exploration.css and so does not exist on the home page. An invalid fill is transparent, and the
// border was only 9% blue. The fill is now the raised colour (white) and the border is clearly visible.
test('the light tiles do not depend on a variable that the home page lacks, and have a visible border', () => {
  assert.ok(
    !css.replace(/\/\*[\s\S]*?\*\//g, '').includes('--mist'),
    'home-topics.css must not use --mist (not defined on the home page)',
  );
  const tile = css.match(/\n\.topic-block \{([^}]*)\}/);
  assert.ok(tile);
  assert.match(tile[1], /background:\s*var\(--raised\)/);
  const border = tile[1].match(
    /border:\s*1px solid color-mix\(in srgb, var\(--blue\) (\d+)%, var\(--paper\)\)/,
  );
  assert.ok(border, 'the border mixes the blue into the paper colour');
  assert.ok(Number(border[1]) >= 35, 'at least 35% blue, or the tiles fade into the page again');
});
