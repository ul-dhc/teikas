import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import uiTranslations from '../src/i18n/ui.json' with { type: 'json' };
import { defaultPageSize, resultCard } from '../src/lib/result-card.ts';
import { translateKey } from '../src/lib/ui-text.ts';

// The list of texts is drawn by a script that has to wait for the data of all texts (4 MB in the
// page). Without help the page starts empty, then fills and moves. The first rows are therefore
// in the HTML, and a small script sets the chosen language of the texts and view.
const html = readFileSync('build/teksti/index.html', 'utf8');
const source = readFileSync('src/pages/teksti/index.astro', 'utf8');
const data = JSON.parse(
  html.match(/id="browse-data"[^>]*>([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, '<'),
);
const rowsOf = (mode) =>
  html
    .match(new RegExp(`<template data-first-rows="${mode}"[^>]*>([\\s\\S]*?)</template>`))[1]
    .match(/<li class="result-card[\s\S]*?<\/li>/g);
const idsOf = (rows) => rows.map((row) => row.match(/data-id="(\d+)"/)[1]);
const withoutIcons = (text) => text.replace(/<i\b[^>]*><\/i>|<svg\b[\s\S]*?<\/svg>/g, '');

test('the page holds the first rows of the list for each language of the texts', () => {
  for (const mode of ['parallel', 'lv', 'de']) {
    const rows = rowsOf(mode);
    assert.equal(rows.length, defaultPageSize, mode);
    const expected = data
      .map((record) => record.id)
      .sort((a, b) => a.localeCompare(b, 'lv', { numeric: true }))
      .slice(0, defaultPageSize);
    assert.deepEqual(idsOf(rows), expected, `${mode}: the texts the script shows first`);
  }
});

test('each set shows the texts in its language, as the script does', () => {
  const [parallel, lv, de] = ['parallel', 'lv', 'de'].map((mode) => rowsOf(mode).join(''));
  assert.match(parallel, /<small lang="de">/);
  assert.match(parallel, /class="result-excerpt is-parallel"/);
  assert.doesNotMatch(lv, /lang="de"|is-parallel/);
  assert.match(de, /<h2><a [^>]*><span lang="de">/);
  assert.doesNotMatch(de, /is-parallel|<small/);
});

test('the rows are written by the same code that the script draws them with', () => {
  const tr = (key, values) => translateKey(uiTranslations, 'lv', key, values);
  const context = (mode) => ({
    base: '/teikas/',
    tr,
    mode,
    view: 'list',
    terms: [],
    searchIndex: null,
  });
  const state = { pinned: false, expanded: false };
  for (const mode of ['parallel', 'lv', 'de']) {
    const record = data.find((item) => item.id === idsOf(rowsOf(mode))[0]);
    assert.equal(
      withoutIcons(rowsOf(mode)[0]),
      withoutIcons(resultCard(record, context(mode), state)),
      mode,
    );
  }
  const script = source.slice(source.indexOf('<script>\n    import'));
  assert.match(script, /resultCard\(/, 'the page script draws a row with resultCard');
  assert.doesNotMatch(script, /function (item|title|excerpt|marked)\b/);
});

// The script that runs while the page is read, run here against a small stand-in for the page.
const firstFrame = source.match(
  /<script is:inline>\s*(try \{[\s\S]*?\} catch \{\})\s*<\/script>/,
)[1];
function run({
  search = '',
  lang = 'lv',
  mode = 'parallel',
  view = null,
  pins = null,
  checked = [true, true],
  years = [
    { value: '1631', min: '1631', max: '1939' },
    { value: '1939', min: '1631', max: '1939' },
  ],
} = {}) {
  const result = { pressed: {}, appended: [] };
  const button = (key, value) => ({
    dataset: { [key]: value },
    setAttribute: (_name, state) => (result.pressed[`${key}=${value}`] = state),
  });
  const textButtons = ['lv', 'de', 'parallel'].map((value) => button('textMode', value));
  const viewButtons = ['list', 'grid'].map((value) => button('view', value));
  const controls = {
    querySelectorAll: (selector) =>
      selector === 'input[type="range"]' ? years : checked.map((box) => ({ checked: box })),
  };
  const listHead = {};
  const templates = Object.fromEntries(
    ['parallel', 'lv', 'de'].map((name) => [
      name,
      { content: { cloneNode: () => `rows:${name}` } },
    ]),
  );
  const root = {
    dataset: {},
    querySelectorAll: (selector) =>
      selector === '[data-text-mode]' ? textButtons : selector === '[data-view]' ? viewButtons : [],
    querySelector: (selector) =>
      selector === '[data-controls]'
        ? controls
        : selector === '[data-list-head]'
          ? listHead
          : selector === '[data-results]'
            ? { append: (node) => result.appended.push(node) }
            : (templates[selector.match(/data-first-rows="(\w+)"/)?.[1]] ?? null),
  };
  const document = {
    documentElement: { dataset: { contentMode: mode, uiLang: lang } },
    querySelector: () => root,
  };
  const stored = { 'teikas-browse-view': view, 'teikas-pins': pins };
  const localStorage = { getItem: (key) => stored[key] ?? null };
  new Function('document', 'localStorage', 'location', firstFrame)(document, localStorage, {
    search,
  });
  return { ...result, root, listHead };
}

test('the first rows are used when the script would draw exactly them', () => {
  for (const mode of ['parallel', 'lv', 'de'])
    assert.deepEqual(run({ mode }).appended, [`rows:${mode}`], mode);
  assert.deepEqual(run({ pins: '[]', view: 'list' }).appended, ['rows:parallel']);
});

test('they are left out whenever the script would draw other rows', () => {
  const left = {
    'a filter or search in the address': { search: '?theme=Dievs' },
    'a language other than Latvian': { lang: 'de' },
    'the grid view': { view: 'grid' },
    'a pinned text': { pins: '["130101002"]' },
    'an unchecked filter option': { checked: [true, false] },
    'a changed first year': {
      years: [
        { value: '1700', min: '1631', max: '1939' },
        { value: '1939', min: '1631', max: '1939' },
      ],
    },
    'a changed last year': {
      years: [
        { value: '1631', min: '1631', max: '1939' },
        { value: '1900', min: '1631', max: '1939' },
      ],
    },
    'an unknown language of the texts': { mode: 'fr' },
  };
  for (const [what, choice] of Object.entries(left))
    assert.deepEqual(run(choice).appended, [], what);
});

test('the chosen language of the texts and view are marked before the script runs', () => {
  const { pressed, root, listHead } = run({ mode: 'lv', view: 'grid' });
  assert.deepEqual(pressed, {
    'textMode=lv': 'true',
    'textMode=de': 'false',
    'textMode=parallel': 'false',
    'view=list': 'false',
    'view=grid': 'true',
  });
  assert.equal(root.dataset.view, 'grid');
  assert.equal(listHead.hidden, true);
  const list = run({});
  assert.equal(list.root.dataset.view, 'list');
  assert.equal(list.listHead.hidden, false);
});

test('the parts that do not depend on a choice are in the HTML in the state the script ends with', () => {
  // the arrow of the sort order and the marked column: these were added later by the script
  assert.match(html, /<button[^>]*class="sort-direction"[^>]*data-direction="ascending"/);
  assert.match(html, /<button[^>]*data-column-sort="id"[^>]*aria-pressed="true"/);
  // the filled part of the year slider
  assert.match(html, /class="dual-range"[^>]*style="--range-left:0%;--range-right:0%"/);
  // the script uses what is there instead of making its own
  assert.doesNotMatch(source, /sortDirectionButton\s*=\s*document\.createElement/);
});

test('the scrollbar has its place from the start, so the page does not move when it appears', () => {
  assert.match(source, /<style is:global>[\s\S]*html\s*\{\s*scrollbar-gutter:\s*stable;?\s*\}/);
});

test('the rows come with the table, and the script runs while the page is read, before the data', () => {
  const sets = html.indexOf('data-first-rows');
  const head = html.indexOf('data-list-head');
  const list = html.indexOf('data-results', head);
  const marker = html.indexOf("querySelector('[data-browser]')", list);
  const dataStart = html.indexOf('id="browse-data"');
  assert.ok(sets > 0 && head > sets, 'the sets of rows are before the table head');
  assert.ok(list > head && marker > list && dataStart > marker, 'the script follows the list');
  assert.doesNotMatch(
    html.slice(marker - 200, marker + 2000),
    /type="module"|\bdefer\b|\basync\b/,
    'a module script waits until the whole page has arrived',
  );
});
