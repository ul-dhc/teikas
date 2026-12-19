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

// In a narrower window the three counts did not fit side by side and the label "pierakstītāji" was broken
// in the middle ("pierakstī-tāji"). A fixed breakpoint cannot fix this: the room in a tile depends on how
// many tiles are in a row, on the language and on the A-/A+ text size. So the tile is a container, and
// when its content is narrower than three columns need, the counts go one under another.
test('narrow tiles put the counts under each other, and no label is broken inside a word', () => {
  const tile = css.match(/\n\.topic-block \{([^}]*)\}/);
  assert.ok(tile);
  assert.match(tile[1], /container-type:\s*inline-size/);

  const query = css.match(/@container \(max-width: ([\d.]+)rem\) \{([\s\S]*?)\n\}\n/);
  assert.ok(query, 'a container query on the tile must stack the counts');
  // Three columns of the longest label ("pierakstītāji", 4.09rem) plus two gaps (0.55rem) need 13.4rem.
  assert.ok(Number(query[1]) >= 13.4, 'the limit must not be lower than what three columns need');
  assert.match(query[2], /grid-template-columns:\s*1fr\s*;/);
  assert.match(
    query[2],
    /flex-flow:\s*row wrap/,
    'a label that does not fit next to its number wraps under it',
  );

  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(
    !/overflow-wrap:\s*anywhere/.test(
      plain.match(/[^{}]*\.topic-totals[^{}]*\{[^}]*\}/g)?.join('') ?? '',
    ),
  );
  assert.ok(
    !/\.topic-totals span span[^{]*\{[^}]*overflow-wrap/.test(plain),
    'labels are not broken inside a word',
  );

  // A media query must not restyle the counts: the container query alone decides, or the two would disagree.
  for (const block of plain.split(/\n(?=@media)/).slice(1)) {
    assert.ok(
      !block.split('\n}\n')[0].includes('.topic-totals'),
      'no @media rule for .topic-totals',
    );
  }
});
