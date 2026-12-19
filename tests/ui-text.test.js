import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator, translateKey } from '../src/lib/ui-text.ts';

// The map page showed raw keys such as "map.filterAll.theme" for a moment on load, because its
// script asked window.teikasT, which BaseLayout defines a little later. The map script now looks
// the texts up itself with translateKey; these tests check that lookup and that the map keeps
// doing so.
const dictionary = {
  'map.filterAll.theme': { lv: 'Visas', de: 'Alle', en: 'All' },
  'map.undatedNote': {
    lv: '{count} teikas ({percent}%)',
    de: '{count} Sagen',
    en: '{count} tales',
  },
  'only.latvian': { lv: 'Tikai latviski' },
};

test('translateKey gives the text in the asked language', () => {
  assert.equal(translateKey(dictionary, 'lv', 'map.filterAll.theme'), 'Visas');
  assert.equal(translateKey(dictionary, 'de', 'map.filterAll.theme'), 'Alle');
  assert.equal(translateKey(dictionary, 'en', 'map.filterAll.theme'), 'All');
});

test('translateKey falls back to Latvian, and for an unknown key to the key itself', () => {
  assert.equal(translateKey(dictionary, 'en', 'only.latvian'), 'Tikai latviski');
  assert.equal(translateKey(dictionary, 'lv', 'no.such.key'), 'no.such.key');
});

test('translateKey fills {name} from the values, and an absent value gives an empty text', () => {
  assert.equal(
    translateKey(dictionary, 'lv', 'map.undatedNote', { count: 2997, percent: 84 }),
    '2997 teikas (84%)',
  );
  assert.equal(translateKey(dictionary, 'en', 'map.undatedNote', { count: 5 }), '5 tales');
  assert.equal(translateKey(dictionary, 'lv', 'map.undatedNote'), ' teikas (%)');
});

test('createTranslator reads the dictionary from the page and the language at every call', () => {
  const dataset = { uiLang: 'de' };
  globalThis.document = {
    querySelector: (selector) =>
      selector === '#ui-translations' ? { textContent: JSON.stringify(dictionary) } : null,
    documentElement: { dataset },
  };
  try {
    const tr = createTranslator();
    assert.equal(tr('map.filterAll.theme'), 'Alle');
    dataset.uiLang = 'en';
    assert.equal(tr('map.filterAll.theme'), 'All');
    delete dataset.uiLang;
    assert.equal(tr('map.filterAll.theme'), 'Visas');
    assert.equal(tr('map.undatedNote', { count: 3, percent: 1 }), '3 teikas (1%)');
  } finally {
    delete globalThis.document;
  }
});

test('the map and the text list read the texts themselves and do not wait for window.teikasT', () => {
  for (const file of ['src/map/main.ts', 'src/pages/teksti/index.astro']) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /tr = createTranslator\(\)/, file);
    assert.ok(!source.includes('teikasT'), `${file}: a key must never be shown while waiting`);
  }
});
