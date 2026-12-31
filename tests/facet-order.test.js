import { test } from 'node:test';
import assert from 'node:assert/strict';
import collectors from '../teikas_json/collectors.json' with { type: 'json' };
import { formatPersonName } from '../src/lib/person-names.js';
import { compareFacets, percentOf } from '../src/ml-index/facet-order.js';

test('shares have one decimal and a non-empty part is never shown as zero', () => {
  assert.equal(percentOf(1, 3, 'en'), '33.3');
  assert.equal(percentOf(1, 3, 'lv'), '33,3');
  assert.equal(percentOf(1, 100000, 'en'), '<0.1');
  assert.equal(percentOf(1, 100000, 'lv'), '<0,1');
  assert.equal(percentOf(0, 100, 'en'), '0');
  assert.equal(percentOf(0, 0, 'en'), '0');
  assert.equal(percentOf(5, 5, 'en'), '100');
});

test('facet rows follow the chosen order and ties fall back to the names', () => {
  const rows = [
    { count: 2, label: 'Bērzi', code: 'B2' },
    { count: 5, label: 'Ozols', code: 'A10' },
    { count: 2, label: 'Alksnis', code: 'A9' },
  ];
  const sorted = (order, people = false) =>
    rows
      .slice()
      .sort((a, b) => compareFacets(order, people, 'lv', a, b))
      .map((row) => row.label);
  assert.deepEqual(sorted('count-desc'), ['Ozols', 'Alksnis', 'Bērzi']);
  assert.deepEqual(sorted('count-asc'), ['Alksnis', 'Bērzi', 'Ozols']);
  assert.deepEqual(sorted('name'), ['Alksnis', 'Bērzi', 'Ozols']);
  // Codes are compared as numbers: A9 comes before A10.
  assert.deepEqual(sorted('code'), ['Alksnis', 'Ozols', 'Bērzi']);
});

test('person names sort by the catalogue form, surname first, not by the shown name', () => {
  const people = collectors.filter((person) => person.fullName.includes(', ')).slice(0, 300);
  // A pair whose order by the shown "Name Surname" differs from the order by "Surname, Name".
  const [first, second] = people
    .flatMap((a) => people.map((b) => [a, b]))
    .find(
      ([a, b]) =>
        formatPersonName(a.fullName).localeCompare(formatPersonName(b.fullName), 'lv') < 0 &&
        a.fullName.localeCompare(b.fullName, 'lv') > 0,
    );
  const shown = [first, second].map((person) => ({
    count: 1,
    label: formatPersonName(person.fullName),
  }));
  const sorted = shown
    .slice()
    .sort((a, b) => compareFacets('name', true, 'lv', a, b))
    .map((row) => row.label);
  assert.deepEqual(sorted, [shown[1].label, shown[0].label]);
});
