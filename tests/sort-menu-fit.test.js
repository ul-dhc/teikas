import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import uiTranslations from '../src/i18n/ui.json' with { type: 'json' };

// The sort list of the people page and of the text page is a box with a fixed width. A+ and A−
// change the root font size: the text and every padding in rem follow it, a width in px does not.
// With a width in px the longest German label ("Zufällige Reihenfolge", "Nach Aufzeichnenden")
// no longer fitted at 120% and wrapped into two lines inside a box of one line.
const polish = readFileSync('src/styles/polish.css', 'utf8');
const typeScale = readFileSync('src/styles/type-scale.css', 'utf8');

const declarations = (selector) => {
  const block = polish.match(new RegExp(`^${selector} \\{([^}]*)\\}`, 'm'));
  assert.ok(block, `the rule ${selector} exists in polish.css`);
  return Object.fromEntries(
    block[1]
      .replace(/\/\*.*?\*\//g, '')
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => [
        line.slice(0, line.indexOf(':')).trim(),
        line.slice(line.indexOf(':') + 1).trim(),
      ]),
  );
};
const remOf = (value) => {
  const match = /^([\d.]+)rem$/.exec(value);
  assert.ok(match, `"${value}" is in rem`);
  return Number(match[1]);
};

const menu = declarations('\\.sort-menu');
const summary = declarations('\\.sort-menu > summary');
const options = declarations('\\.sort-menu-options');
const optionButton = declarations('\\.sort-menu-options button');
const textSize = remOf(typeScale.match(/--text-xs:\s*([\d.]+rem)/)[1]);

test('the box of the sort list is sized in rem, so it grows with A+', () => {
  assert.match(menu.width, /rem$/, 'the width of .sort-menu');
  const [top, right, bottom, left] = summary.padding.split(/\s+/);
  assert.equal(remOf(left) > 0 && remOf(right) > 0, true, 'the paddings of the label are in rem');
  assert.equal(top, '0');
  assert.equal(bottom, '0');
});

// What a label may take: the box without its border, paddings and, in the list, the check column.
// The smallest text size (A−, 90%) is the worst case for what is fixed in px: the border (2 px)
// and the check column (18 px) are a larger part of the box there. A character of the Inter
// labels of this site is at most 0.56 em wide (the widest measured: "Nach Aufzeichnenden").
const rootAtSmallest = 16 * 0.9;
const border = 2 / rootAtSmallest;
const checkColumn = 18 / rootAtSmallest;
const [, right, , left] = summary.padding
  .split(/\s+/)
  .map((value) => (value === '0' ? 0 : remOf(value)));
const pillRoom = remOf(menu.width) - border - left - right;
const listRoom =
  remOf(menu.width) -
  border -
  2 * remOf(options.padding) -
  2 * remOf(optionButton.padding.split(/\s+/)[1]) -
  checkColumn -
  remOf(optionButton.gap);
const labelWidth = (text) => text.length * 0.56 * textSize;

const buildOf = (file) => readFileSync(file, 'utf8');
const menuKeys = (file, attribute, prefix) =>
  [
    ...buildOf(file)
      .match(/<div class="sort-menu-options">(.*?)<\/div>/s)[1]
      .matchAll(new RegExp(`${attribute}="([\\w.]+)"`, 'g')),
  ].map(([, key]) => `${prefix}${key}`);

const lists = {
  'people page': menuKeys('build/personas/index.html', 'data-copy', 'persons.'),
  'text page': menuKeys('build/teksti/index.html', 'data-i18n', ''),
};

test('the sort lists were found in the built pages', () => {
  assert.equal(lists['people page'].length, 5);
  assert.equal(lists['text page'].length, 7);
  for (const key of Object.values(lists).flat()) {
    assert.ok(uiTranslations[key], `${key} is in ui.json`);
  }
});

test('every label of a sort list fits one line in every language, in the box and in the list', () => {
  let checked = 0;
  for (const [page, keys] of Object.entries(lists)) {
    for (const key of keys) {
      for (const language of ['lv', 'de', 'en']) {
        const text = uiTranslations[key][language];
        const width = labelWidth(text);
        assert.ok(
          width <= pillRoom,
          `${page}, ${language}: "${text}" needs ${width.toFixed(2)}rem, the box has ${pillRoom.toFixed(2)}rem`,
        );
        assert.ok(
          width <= listRoom,
          `${page}, ${language}: "${text}" needs ${width.toFixed(2)}rem, the list has ${listRoom.toFixed(2)}rem`,
        );
        checked += 1;
      }
    }
  }
  assert.equal(checked, 36);
});
