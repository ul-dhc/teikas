// The filters of narrators, collectors and places work on IDs, so that two people with the same name
// stay two people. Older links and saved states carry names; they still work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { entityOptions, entityValue, resolveEntityValue } from '../src/lib/entity-filter.ts';
import { embedded } from './built-data.js';

const record = (narratorId, narrator, placeId = 'place-1', place = 'Rīga') => ({
  narratorId,
  narrator,
  collectorId: 'collector-1',
  collector: 'Ābele',
  placeId,
  place,
});
const records = [
  record('narrator-1', 'Anna Bērziņa'),
  record('narrator-2', 'Anna Bērziņa', 'place-2', 'Rīga'),
  record('narrator-3', 'Jānis Ozols'),
  record('narrator-3', 'Jānis Ozols'),
  record('narrator-4', ''),
  record('', ''),
];

test('every ID with a name is one option, in the order of the records', () => {
  assert.deepEqual(
    entityOptions(records, 'narrator').map((option) => option.id),
    ['narrator-1', 'narrator-2', 'narrator-3'],
  );
});

test('two people with the same name are two options; their IDs tell them apart', () => {
  assert.deepEqual(entityOptions(records, 'narrator'), [
    { id: 'narrator-1', name: 'Anna Bērziņa', label: 'Anna Bērziņa (narrator-1)' },
    { id: 'narrator-2', name: 'Anna Bērziņa', label: 'Anna Bērziņa (narrator-2)' },
    { id: 'narrator-3', name: 'Jānis Ozols', label: 'Jānis Ozols' },
  ]);
  assert.deepEqual(
    entityOptions(records, 'place').map((option) => [option.id, option.label]),
    [
      ['place-1', 'Rīga (place-1)'],
      ['place-2', 'Rīga (place-2)'],
    ],
    'two places with one name are told apart as well',
  );
});

test('a record is filtered by the ID of its person; without a name it is unknown', () => {
  assert.equal(entityValue(records[1], 'narrator'), 'narrator-2');
  assert.equal(entityValue(records[4], 'narrator'), '__unknown__');
  assert.equal(entityValue(records[5], 'narrator'), '__unknown__');
});

test('an ID in an address stands for its person, an ID without a name for the unknown option', () => {
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'narrator-2'), ['narrator-2']);
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'narrator-4'), ['__unknown__']);
  assert.deepEqual(resolveEntityValue(records, 'narrator', '__unknown__'), ['__unknown__']);
});

test('a name, as older links and saved states wrote it, stands for everyone with that name', () => {
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'Jānis Ozols'), ['narrator-3']);
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'Anna Bērziņa'), [
    'narrator-1',
    'narrator-2',
  ]);
  assert.deepEqual(resolveEntityValue(records, 'place', 'Rīga'), ['place-1', 'place-2']);
});

test('a value that matches nothing stays a filter, and an empty one is no filter', () => {
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'narrator-9999'), ['narrator-9999']);
  assert.deepEqual(resolveEntityValue(records, 'narrator', 'Nav tādas'), ['Nav tādas']);
  assert.deepEqual(resolveEntityValue(records, 'narrator', ''), []);
});

const browseRecords = embedded('build/teksti/index.html', 'browse-data');

test('in the corpus every person and place with a name is one option and their names can be found by ID', () => {
  for (const field of ['narrator', 'collector', 'place']) {
    const options = entityOptions(browseRecords, field),
      ids = new Set(browseRecords.filter((r) => r[field]).map((r) => r[`${field}Id`]));
    assert.equal(options.length, ids.size, field);
    for (const option of options)
      assert.deepEqual(resolveEntityValue(browseRecords, field, option.id), [option.id]);
  }
});
