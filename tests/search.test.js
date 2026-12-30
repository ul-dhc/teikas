import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeSearch,
  createSearchMetadata,
  matchesLegendSearch,
  splitSearchTerms,
} from '../src/lib/search.ts';
const source = JSON.parse(
  readFileSync(new URL('../teikas_json/legends.json', import.meta.url), 'utf8'),
);
const record = {
  id: '130101001',
  volume: '13',
  place: 'Brukna',
  narrator: 'Anna',
  collector: 'Šimiņš',
  year: '1891',
  titleLv: 'Dievs rada pasauli',
  chapterLv: 'Dievs',
  titleDe: 'Gott erschafft die Welt',
  chapterDe: 'Gott',
};
const terms = (query) => [normalizeSearch(query)];
test('text browser searches full texts and metadata while preserving text language selection', () => {
  const text = {
    lv: 'Sākums. ' + 'x '.repeat(600) + 'Apslēpts dārgums.',
    de: 'Ein Igel trägt Nadeln.',
    metadata: 'Etnogrāfiskas ziņas. 1891.',
  };
  for (const query of ['dargums', 'Simins', 'Brukna', 'Anna', '1891', 'etnografiskas', '130101001'])
    assert.ok(matchesLegendSearch(record, terms(query), text, 'lv'), query);
  assert.ok(matchesLegendSearch(record, terms('Igel'), text, 'de'));
  assert.ok(matchesLegendSearch(record, terms('Igel'), text, 'parallel'));
  assert.equal(matchesLegendSearch(record, terms('Igel'), text, 'lv'), false);
  assert.equal(matchesLegendSearch(record, terms('dargums'), text, 'de'), false);
  assert.ok(
    matchesLegendSearch(
      record,
      [normalizeSearch('dārgums'), normalizeSearch('Brukna')],
      text,
      'lv',
    ),
  );
  assert.equal(matchesLegendSearch(record, terms('navtadasteikas'), text, 'parallel'), false);
  assert.ok(matchesLegendSearch(record, [], undefined, 'lv'));
});
test('metadata includes original annotations and resolved source information without adding legend text', () => {
  const metadata = createSearchMetadata(source[0], [
    'Brukna',
    'Šimiņš',
    '1891',
    'Etnogrāfiskas ziņas',
  ]);
  for (const query of ['Brukna', 'Šimiņš', '1891', 'Etnogrāfiskas ziņas', 'rumaņiem'])
    assert.ok(normalizeSearch(metadata).includes(normalizeSearch(query)));
  assert.ok(!metadata.includes(source[0].text.lv));
});
test('built search index retains every source ID and supports the title-filter handoff', () => {
  const index = JSON.parse(
    readFileSync(new URL('../build/search-index.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(
    index.map((row) => row.id),
    source.map((row) => row.id),
  );
  const first = index.find((row) => row.id === record.id);
  for (const query of ['krokes', 'Simins', 'Brukna', '1891', 'rumaņiem'])
    assert.ok(matchesLegendSearch(record, terms(query), first, 'parallel'), query);
  // The title filter excludes this body-only word; the browser finds the legend.
  assert.ok(
    !normalizeSearch(
      record.titleLv + ' ' + record.titleDe + ' ' + record.chapterLv + ' ' + record.chapterDe,
    ).includes('krokes'),
  );
  assert.equal(
    index.filter((text) =>
      matchesLegendSearch(
        {
          ...record,
          id: text.id,
          place: '',
          narrator: '',
          collector: '',
          year: '',
          titleLv: '',
          titleDe: '',
          chapterLv: '',
          chapterDe: '',
        },
        terms('krokes'),
        text,
        'parallel',
      ),
    ).length,
    1,
  );
});
test('the placeholder name of unknown people is neither found nor sorted as a name', () => {
  const index = JSON.parse(
    readFileSync(new URL('../build/search-index.json', import.meta.url), 'utf8'),
  );
  const html = readFileSync(new URL('../build/teksti/index.html', import.meta.url), 'utf8');
  const browse = JSON.parse(
      html.match(/<script[^>]*id="browse-data"[^>]*>([\s\S]*?)<\/script>/)[1],
    ),
    texts = new Map(index.map((row) => [row.id, row]));
  for (const row of browse) if (!row.collector) assert.equal(row.collectorSort, '', row.id);
  assert.equal(
    browse.filter((row) =>
      matchesLegendSearch(row, terms('nezināms'), texts.get(row.id), 'parallel'),
    ).length,
    5,
  );
});

test('splitSearchTerms keeps a phrase in quotes together, in any kind of quotation marks', () => {
  assert.deepEqual(splitSearchTerms('Dievs velns'), ['Dievs', 'velns']);
  assert.deepEqual(splitSearchTerms('"Reiz bija" velns'), ['Reiz bija', 'velns']);
  // The marks of Latvian and German typing, and the French ones, work like the plain ones.
  assert.deepEqual(splitSearchTerms('„Reiz bija“ velns'), ['Reiz bija', 'velns']);
  assert.deepEqual(splitSearchTerms('“Reiz bija” velns'), ['Reiz bija', 'velns']);
  assert.deepEqual(splitSearchTerms('«Reiz bija»'), ['Reiz bija']);
  // A quote that is not closed does not stay in the word, and a repeated word counts once.
  assert.deepEqual(splitSearchTerms('"velns Velns'), ['velns']);
  assert.deepEqual(splitSearchTerms('  '), []);
  assert.deepEqual(splitSearchTerms('""'), []);
});
test('a soft hyphen or a zero-width character inside a word does not hide the word', () => {
  assert.equal(normalizeSearch('Fel\u00adder'), 'felder');
  assert.equal(normalizeSearch('Fel\u200bder\ufeff'), 'felder');
  // The German text of legend 130115018 (as of the first corpus) had a soft hyphen inside 'Felder'.
  const text = { lv: '', de: 'Auf den Fel\u00adder wächst Korn.' };
  assert.ok(matchesLegendSearch(record, [normalizeSearch('Felder')], text, 'de'));
  assert.ok(matchesLegendSearch(record, [normalizeSearch('Fel\u00adder')], text, 'de'));
});
