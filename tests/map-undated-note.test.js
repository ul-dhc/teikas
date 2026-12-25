import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import uiTranslations from '../src/i18n/ui.json' with { type: 'json' };
import { translateKey } from '../src/lib/ui-text.ts';

// The filter panel of the map has a row "Iekļaut nedatētās teikas" with a small note under it
// ("2997 teikas (84%) nav datētas"). The note used to be an empty element that the map script
// filled, so in the first frames the row was one line shorter and the buttons below it jumped
// down by about 40px when the script ran. The note is now part of the built page. These tests
// read the built page (run `npm run build` first).
const page = readFileSync('build/karte/index.html', 'utf8');
const noteOf = (html) => html.match(/<small[^>]*data-map-undated-note[^>]*>([\s\S]*?)<\/small>/);

test('the built map page has the undated note in the Latvian text of the dictionary', () => {
  const note = noteOf(page);
  assert.ok(note, 'the note element must be in the page');
  const count = page.match(/data-undated-count="(\d+)"/)[1];
  const percent = page.match(/data-undated-percent="(\d+)"/)[1];
  // The same values and the same text as the script puts there in Latvian, so that the text
  // does not change when the script runs.
  assert.equal(note[1], translateKey(uiTranslations, 'lv', 'map.undatedNote', { count, percent }));
  assert.match(note[1], /^\d+ teikas \(\d+%\) nav datētas$/);
});

test('the map script writes the note from the same values and the same dictionary key', () => {
  const script = readFileSync('src/map/main.ts', 'utf8');
  assert.match(
    script,
    /\[data-map-undated-note\]'\)!\.textContent = tr\('map\.undatedNote', \{\s*count: page\.dataset\.undatedCount \|\| '0',\s*percent: page\.dataset\.undatedPercent \|\| '0',\s*\}\)/,
  );
});
