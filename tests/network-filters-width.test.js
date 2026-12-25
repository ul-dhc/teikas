import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dashboardCopy, networkCopy } from '../src/network/copy.ts';

// The column of the network filters (data page) was 240px at every text size, while the names of
// its menus grow with A+: at 120% "Mezgli katrā kategorijā" and "Deutsche Übersetzung" had to be
// cut. The column now grows with the text size, and every name fits whole beside its value.
const panels = readFileSync('src/styles/filter-panels.css', 'utf8');
const typeScale = readFileSync('src/styles/type-scale.css', 'utf8');

const rule = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&');
  const block = panels.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'));
  assert.ok(block, `the rule ${selector} exists`);
  return Object.fromEntries(
    block[1]
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => [
        line.slice(0, line.indexOf(':')).trim(),
        line.slice(line.indexOf(':') + 1).trim(),
      ]),
  );
};
const remOf = (value) => Number(/^([\d.]+)rem$/.exec(value)?.[1]);

const columns = rule('.ml-data-page .ml-network-workspace')['grid-template-columns'];
const [, columnRem, columnFloor] =
  /^max\(([\d.]+)rem, (\d+)px\) minmax\(0, 1fr\)$/.exec(columns) ?? [];

test('the column of the network filters grows with A+ and is never narrower than at 100%', () => {
  assert.ok(columnRem, `the first column is max(<rem>, <px>), not "${columns}"`);
  assert.equal(Number(columnRem) * 16, Number(columnFloor), 'the floor is the width at 100%');
});

// Widths of the names and values in em of the menu text, measured in Chrome with Inter (the font
// of the site where it is installed): width in px at 12px divided by 12, rounded up. A new or
// changed text has to be measured and added here.
const measured = {
  'Mezgli katrā kategorijā': 10.71,
  Sējumi: 3.18,
  Tēmas: 3.12,
  Vietas: 2.94,
  Pierakstītāji: 5.48,
  Teicēji: 3.04,
  'Vācu tulkojums': 7.17,
  Visi: 1.71,
  'Knoten je Kategorie': 9.31,
  Bände: 3.01,
  Themen: 3.87,
  Orte: 2.06,
  Sammler: 4.16,
  Erzähler: 3.89,
  'Deutsche Übersetzung': 10.87,
  Alle: 1.76,
  'Nodes per category': 9.43,
  Volumes: 4.06,
  Themes: 3.81,
  Places: 3.13,
  Collectors: 4.79,
  Narrators: 4.47,
  'German translation': 8.98,
  All: 1.18,
  100: 1.67,
};

// The line of a menu: the name, 8px, the value, 12px, the arrow (14px); borders and paddings of
// the panel and of the menu around it. What is in px weighs most at the smallest text size (A−).
const textSize = remOf(typeScale.match(/--text-xs:\s*([\d.]+rem)/)[1]);
const panelPadding = remOf(panels.match(/--filter-panel-padding:\s*([\d.]+rem)/)[1]);
const triggerPadding = remOf(
  rule(
    ':root body .platform-filter-panel :is(.multi-select > summary, .ml-select-trigger)',
  ).padding.split(/\s+/)[1],
);
const sparePx = 4; // for a font a little wider than Inter

test('the name of every menu of the network filters fits whole beside its value and arrow', () => {
  const keys = ['topics', 'types', 'counties', 'collectors', 'narrators', 'translation'];
  let checked = 0;
  for (const scale of [0.9, 1, 1.2]) {
    const root = 16 * scale;
    const column = Math.max(Number(columnRem) * root, Number(columnFloor));
    const room = column - 2 * panelPadding * root - 2 * triggerPadding * root - 4;
    for (const language of ['lv', 'de', 'en']) {
      const all = dashboardCopy[language].all;
      const menus = [
        [networkCopy[language].limit, ['100', all]],
        ...keys.map((key) => [dashboardCopy[language][key], [all]]),
      ];
      for (const [name, values] of menus) {
        for (const text of [name, ...values]) {
          assert.ok(measured[text], `"${text}" has a measured width`);
        }
        const value = Math.max(...values.map((text) => measured[text]));
        const needs = (measured[name] + value) * textSize * root + 8 + 12 + 14;
        assert.ok(
          needs + sparePx <= room,
          `${language} at ${scale * 100}%: "${name}" with its value needs ${needs.toFixed(1)}px, the line has ${room.toFixed(1)}px`,
        );
        checked += 1;
      }
    }
  }
  assert.equal(checked, 63);
});
