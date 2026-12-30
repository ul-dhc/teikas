import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { createTranslator } from '../src/lib/translate.js';
import { translateKey } from '../src/lib/ui-text.ts';
import { writeStored } from '../src/lib/storage.js';
import { compactCode } from './compact.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('../src/pages/teksti/index.astro');
const layout = read('../src/layouts/BaseLayout.astro');
const ui = JSON.parse(read('../src/i18n/ui.json'));
const markup = page.slice(
  page.indexOf('<BaseLayout'),
  page.indexOf('<script', page.indexOf('<BaseLayout')),
);

test('text browser filter headings, column headers and sort choices have their own translation keys', () => {
  const expected = {
    'filters.themes': 1,
    'filters.narrators': 1,
    'filters.collectors': 1,
    'filters.places': 1,
    'filters.volumes': 1,
    'persons.narrator': 1,
    'persons.collector': 1,
    'browser.titleColumn': 1,
    'meta.place': 1,
    'meta.year': 1,
    // once in the <select> and once in the custom sort menu
    'browser.random': 2,
    'browser.byTitle': 2,
    'browser.byId': 2,
    'browser.byPlace': 2,
    'browser.byCollector': 2,
    'browser.byNarrator': 2,
    'browser.byYear': 2,
  };
  for (const [key, count] of Object.entries(expected)) {
    const labels = [...markup.matchAll(new RegExp(`data-i18n="${key}">([^<]*)<`, 'g'))].map(
      (match) => match[1].trim(),
    );
    assert.deepEqual(labels, Array(count).fill(ui[key].lv), key);
  }
  // the summary shows whichever sort is chosen, so it must not be tied to one key
  assert.doesNotMatch(markup, /data-sort-label[^>]*data-i18n=|data-i18n=[^>]*data-sort-label/);
});

// Runs the translator from the layout against a minimal DOM.
test('switching languages keeps the key even when a translated word is shared by several keys', () => {
  const dictionary = {
    plural: { lv: 'Teicēji', de: 'Erzähler', en: 'Narrators' },
    singular: { lv: 'Teicējs', de: 'Erzähler', en: 'Narrator' },
    'header.dark': ui['header.dark'],
    'header.light': ui['header.light'],
  };
  const start = layout.search(/type UiLang\s*=/);
  const end = layout.indexOf('const translatePageLabel');
  assert.ok(start > 0 && end > start);
  const script = ts.transpileModule(layout.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ESNext },
  }).outputText;

  const textNode = {
    textContent: ' Teicēji ',
    parentElement: { dataset: {}, closest: () => null },
  };
  const attributes = { title: 'Teicēji' };
  const element = {
    dataset: {},
    getAttribute: (name) => attributes[name] ?? null,
    setAttribute: (name, value) => {
      attributes[name] = value;
    },
  };
  const button = (lang) => ({
    dataset: { uiLang: lang },
    setAttribute() {},
    addEventListener() {},
  });
  // The page has one element that the layout looks up by a selector: it stands for the theme button
  // as well as for the element that holds the dictionary.
  const themeAttributes = {};
  const themeButton = {
    textContent: JSON.stringify(dictionary),
    dataset: {},
    getAttribute: (name) => themeAttributes[name] ?? null,
    setAttribute: (name, value) => {
      themeAttributes[name] = value;
    },
    addEventListener() {},
    getBoundingClientRect() {},
  };
  const document = {
    body: {},
    documentElement: { dataset: {}, classList: { remove() {} } },
    querySelector: () => themeButton,
    querySelectorAll: (selector) =>
      selector === '*' ? [element, themeButton] : ['lv', 'de', 'en'].map(button),
    createTreeWalker: () => {
      let done = false;
      return { nextNode: () => (done ? null : ((done = true), textNode)) };
    },
  };
  const window = { dispatchEvent() {} };
  // The modules the layout imports are the real ones; only the page is missing.
  new Function(
    'document',
    'window',
    'doc',
    'NodeFilter',
    'CustomEvent',
    'createTranslator',
    'translateKey',
    'writeStored',
    script,
  )(
    document,
    window,
    document.documentElement,
    { SHOW_TEXT: 4 },
    class {},
    createTranslator,
    translateKey,
    writeStored,
  );

  for (const lang of ['de', 'lv', 'de', 'en', 'lv']) {
    window.applyTeikasUiLanguage(lang);
    assert.equal(textNode.textContent, ` ${dictionary.plural[lang]} `, `text in ${lang}`);
    assert.equal(attributes.title, dictionary.plural[lang], `title in ${lang}`);
    // The theme button names the mode it switches to, in the language of the page.
    assert.equal(themeAttributes['aria-label'], ui['header.dark'][lang], `theme button in ${lang}`);
  }
  assert.notEqual(ui['header.dark'].lv, ui['header.dark'].de);
});

test('filter values and active filter chips written by the page script are translated', () => {
  const script = compactCode(page.slice(page.indexOf('<script', page.indexOf('<BaseLayout'))));
  for (const literal of ["'Visas'", "'Visi'", '} atlasīti`', "'Bez nezināmajām vietām'"]) {
    assert.ok(!script.includes(compactCode(literal)), literal);
  }
  for (const [key, lv] of [
    ['filters.allF', 'Visas'],
    ['filters.allM', 'Visi'],
    ['filters.selected', '{count} atlasīti'],
    ['map.withoutUnknownPlaces', 'Bez nezināmajām vietām'],
  ]) {
    assert.ok(script.includes(`'${key}'`), key);
    assert.equal(ui[key].lv, lv);
    assert.ok(ui[key].de && ui[key].en, key);
  }
  // theme names come from the data, which has German names only; a chapter is told apart by its ID
  assert.match(script, /chapters\.find\(\(?c\)?=>c\.id===value\)/);
  assert.match(script, /\?chapter\.de:chapter\.lv/);
  assert.ok(script.includes(compactCode("'browser.pinnedTag'")));
});
