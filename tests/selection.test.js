import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeSelection, decodeSelection, scopeRecordsToSelection } from '../src/lib/selection.js';
import { selectionLink as overviewLink } from '../src/ml-index/statistics.js';
import { selectionLink as networkLink } from '../src/network/statistics.js';

// Every text of the corpus: the ones on the map and the ones without coordinates.
const map = JSON.parse(readFileSync('src/data/map-data.json', 'utf8'));
const mapped = map.legends.features.map((feature) => ({
  id: String(feature.properties.id),
  longitude: feature.geometry.coordinates[0],
  latitude: feature.geometry.coordinates[1],
}));
const unmapped = map.unmappedLegends.map((legend) => ({ id: String(legend.id) }));
const corpus = [...mapped, ...unmapped].sort((a, b) => a.id.localeCompare(b.id));
const ids = (records) => records.map((record) => record.id);
const sorted = (list) => [...list].sort();
const addressLength = (selection) =>
  `/teikas/teksti/?selection=${encodeURIComponent(selection)}`.length;

// The server answers "URI Too Long" (bug 34) for addresses of about 8000 characters. These limits
// keep clear of it, and of the 2000 that some programs that pass links around cut at.
const SERVER_LIMIT = 8000;

function roundTrips(selected, message) {
  assert.deepEqual(
    sorted(decodeSelection(encodeSelection(ids(selected)), corpus)),
    sorted(ids(selected)),
    message,
  );
}

test('the corpus has the size this file assumes', () => {
  assert.equal(corpus.length, 3586);
  assert.ok(corpus.every((record) => /^\d{9}$/.test(record.id)));
});

test('the 3272 texts of the map start view fit in the address (bug 34)', () => {
  // A plain list of these ids was 8339 characters long and the server refused it.
  const encoded = encodeSelection(ids(mapped));
  assert.ok(addressLength(encoded) < 2500, `${addressLength(encoded)} characters`);
  roundTrips(mapped, 'start view');
});

test('every kind of selection round-trips and stays far below the server limit', () => {
  const selections = new Map([
    ['all texts', corpus],
    ['texts without coordinates', unmapped],
    ['one text', corpus.slice(10, 11)],
    ['two neighbours', corpus.slice(10, 12)],
    ['first and last text', [corpus[0], corpus.at(-1)]],
  ]);
  // The part of the map inside a window, from a small area to all of Latvia.
  for (const half of [0.15, 0.3, 0.6, 1, 1.5, 2.5])
    selections.set(
      `map window ${half}`,
      mapped.filter(
        (record) =>
          Math.abs(record.longitude - 24.6) < half * 2 && Math.abs(record.latitude - 56.9) < half,
      ),
    );
  // Scattered texts, which are the worst case because few of them are neighbours.
  let seed = 7;
  const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (const count of [50, 400, 800, 1800, 2700, 3400])
    selections.set(`${count} random texts`, [...corpus].sort(() => random() - 0.5).slice(0, count));
  // Every second text is the longest possible selection: the most runs, each of one text.
  selections.set(
    'every second text',
    corpus.filter((_, index) => index % 2 === 0),
  );
  for (const [name, selected] of selections) {
    roundTrips(selected, name);
    const length = addressLength(encodeSelection(ids(selected)));
    assert.ok(length < 4500, `${name}: ${length} characters`);
    assert.ok(length < SERVER_LIMIT);
  }
});

test('an empty selection is written as nothing and selects nothing', () => {
  assert.equal(encodeSelection([]), '');
  assert.deepEqual(decodeSelection('', corpus), []);
});

test('the form of the compact selection is the one the comment in selection.js describes', () => {
  const records = ['130101001', '130101002', '130101003', '130101010'].map((id) => ({ id }));
  assert.equal(encodeSelection(ids(records)), 'n9.25gikq-2.7');
  assert.deepEqual(decodeSelection('n9.25gikq-2.7', records), ids(records));
  // The order and repeats of the ids do not matter.
  assert.equal(encodeSelection(['130101010', '130101001', '130101010']), 'n9.25gikq.9');
});

test('ids with leading zeros keep them', () => {
  const records = ['000000000', '000000001', '000000002', '000000007'].map((id) => ({ id }));
  const encoded = encodeSelection(ids(records));
  assert.ok(encoded.startsWith('n9.'));
  assert.deepEqual(decodeSelection(encoded, records), ids(records));
});

test('ids that are not numbers of one length are written as a plain list', () => {
  const people = ['collector-0002', 'collector-0001'];
  assert.equal(encodeSelection(people), 'collector-0001,collector-0002');
  assert.deepEqual(
    decodeSelection(
      'collector-0001,collector-0002',
      people.map((id) => ({ id })),
    ),
    ['collector-0001', 'collector-0002'],
  );
  const mixed = ['5', '22', '130101001'];
  assert.equal(encodeSelection(mixed), '130101001,22,5');
  assert.deepEqual(
    sorted(
      decodeSelection(
        encodeSelection(mixed),
        mixed.map((id) => ({ id })),
      ),
    ),
    sorted(mixed),
  );
});

test('the compact selection selects only texts that exist', () => {
  const some = corpus.slice(0, 200);
  const encoded = encodeSelection(ids(corpus));
  assert.deepEqual(sorted(decodeSelection(encoded, some)), sorted(ids(some)));
  assert.deepEqual(decodeSelection(encoded, []), []);
  assert.deepEqual(decodeSelection(encodeSelection(['999999999']), corpus), []);
  // Ids of another length are not touched by a selection of nine-digit ids.
  assert.deepEqual(decodeSelection(encoded, [{ id: '12345' }, { id: 'abc' }]), []);
});

test('old addresses still work', () => {
  assert.deepEqual(
    sorted(decodeSelection(ids(corpus.slice(0, 3)).join(','), corpus)),
    sorted(ids(corpus.slice(0, 3))),
  );
  assert.deepEqual(sorted(decodeSelection('000000000~999999999', corpus)), sorted(ids(corpus)));
  const range = `${corpus[100].id}~${corpus[199].id}`;
  assert.deepEqual(sorted(decodeSelection(range, corpus)), sorted(ids(corpus.slice(100, 200))));
  assert.deepEqual(decodeSelection('not-a-record', corpus), []);
});

test('a value that is not a well-formed selection selects nothing, quickly', () => {
  const broken = [
    'n9.', // no runs
    'n9.0', // a gap is at least 1
    'n9.1-0', // a run has at least two ids when it has a second part
    'n9.1..2', // empty run
    'n9.1.', // empty run at the end
    'n9.Z', // base 36 is written in lower case
    'n9.1-', // missing second part
    'n9.-1', // missing first part
    'n9.1-1-1', // too many parts
    'n9.abcdefghijk', // number too long to be exact
    'n0.1',
    'n16.1',
    'n99.1',
    'n9 .1',
  ];
  for (const value of broken)
    assert.deepEqual(decodeSelection(value, corpus), [], `"${value}" selected something`);
  // The largest runs that can be written must not make the page loop over their numbers.
  const started = Date.now();
  assert.deepEqual(decodeSelection('n9.zzzzzzzzzz-zzzzzzzzzz', corpus), []);
  assert.deepEqual(sorted(decodeSelection(`n9.1-${'z'.repeat(10)}`, corpus)), sorted(ids(corpus)));
  assert.ok(Date.now() - started < 1000);
});

test('scopeRecordsToSelection works with the compact form', () => {
  const selected = corpus.slice(500, 800);
  assert.deepEqual(
    ids(scopeRecordsToSelection(corpus, encodeSelection(ids(selected)))),
    ids(selected),
  );
  assert.equal(scopeRecordsToSelection(corpus, null), corpus);
  assert.deepEqual(scopeRecordsToSelection(corpus, ''), []);
});

test('the links of the data page open the same texts in the list, and are short', () => {
  for (const link of [overviewLink, networkLink]) {
    const href = link('/teikas/', mapped);
    const value = new URL(href, 'https://example.org').searchParams.get('selection');
    assert.ok(href.length < 2500, `${href.length} characters`);
    assert.deepEqual(sorted(decodeSelection(value, corpus)), sorted(ids(mapped)));
  }
});
