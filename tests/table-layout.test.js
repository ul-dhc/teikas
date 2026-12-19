import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compactCss } from './compact.js';

const css = compactCss(readFileSync(new URL('../src/styles/polish.css', import.meta.url), 'utf8'));

const blocks = {
  wide: css.match(
    /@media\(min-width:851px\)\{\.legend-browser\[data-view=list\] \.browser-main\{container:legend-table\/inline-size\}([\s\S]*?\})\}/,
  ),
  stacked: css.match(/@container legend-table \(max-width:([\d.]+)rem\)\{([\s\S]*?\})\}/),
  rows: [...css.matchAll(/@container legend-table \(max-width:([\d.]+)rem\)\{([\s\S]*?\})\}/g)][1],
};
// the smallest width a column template can take, in rem
const columns = (body) =>
  body
    .match(/grid-template-columns:([^;}]+)/)[1]
    .match(/minmax\([^)]*\)|\S+/g)
    .map((track) => Number(track.match(/^(?:minmax\()?([\d.]+)rem/)[1]));

test('the table fits the narrowest width each of its layouts is used at, in all four text sizes', () => {
  const wide = columns(blocks.wide[1]),
    stacked = columns(blocks.stacked[2]);
  assert.equal(wide.length, 7);
  assert.equal(stacked.length, 5);
  const [, gap] = blocks.wide[1].match(/column-gap:([\d.]+)rem/);
  const [, pinRem, pinPx, pinExtra] = blocks.wide[1].match(
    /padding-right:max\(([\d.]+)rem,calc\((\d+)px \+ ([\d.]+)rem\)\)/,
  );
  // Each layout starts just above the breakpoint of the next narrower one.
  const layouts = [
    [wide, Number(blocks.stacked[1])],
    [stacked, Number(blocks.rows[1])],
  ];
  for (const scale of [0.9, 1, 1.1, 1.2]) {
    const rem = 16 * scale;
    const pin = Math.max(pinRem * rem, Number(pinPx) + pinExtra * rem);
    for (const [tracks, breakpoint] of layouts) {
      const needed = (tracks.reduce((a, b) => a + b) + gap * (tracks.length - 1) + 1) * rem + pin;
      const borders = 2;
      assert.ok(
        needed <= breakpoint * rem - borders,
        `${tracks.length} columns at ${scale}: ${needed} > ${breakpoint * rem}`,
      );
    }
  }
});

test('header and cells never size their columns from content, and the pin keeps its own space', () => {
  for (const body of [blocks.wide[1], blocks.stacked[2]]) {
    const template = body.match(/grid-template-columns:([^;}]+)/)[1];
    assert.doesNotMatch(template, /auto|min-content|max-content|px/);
    assert.match(body, /:is\(\.list-head,\.result-card\)\{grid-template-columns/);
  }
  assert.match(blocks.wide[1], /padding-right:max\([^;}]*44px/);
});

test('stacked and narrow layouts keep every column of information', () => {
  for (const [field, column, row] of [
    ['narrator', 4, 1],
    ['collector', 4, 2],
    ['place', 5, 1],
    ['year', 5, 2],
  ])
    assert.ok(
      blocks.stacked[2].includes(
        `.result-card>.result-${field}{grid-column:${column};grid-row:${row}}`,
      ),
      field,
    );
  assert.match(blocks.rows[2], /\.result-card>:is\(\.card-location,\.card-people\)\{display:block/);
});
