import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translateKey } from '../src/lib/ui-text.ts';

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

test('the map script reads the texts itself and does not wait for window.teikasT', () => {
  const mapScript = readFileSync('src/map/main.ts', 'utf8');
  assert.match(mapScript, /readUiDictionary\(\)/);
  assert.match(mapScript, /translateKey\(uiTexts,/);
  assert.ok(
    !mapScript.includes('teikasT'),
    'a key must never be shown while waiting for BaseLayout',
  );
});
