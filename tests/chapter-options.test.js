import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chapterId,
  chapterIdsForValue,
  chapterLookup,
  chapterOptions,
} from '../src/lib/chapter-options.ts';

// The theme filter of the list of texts tells chapters apart by their four-digit ID. Two chapters
// of the collection are both called "Nauda" (volumes 14 and 15), and a filter by title would
// treat them as one.
const records = [
  { id: '130101001', volume: '13', chapterLv: 'Dievs', chapterDe: 'Gott' },
  { id: '130101002', volume: '13', chapterLv: 'Dievs', chapterDe: 'Gott' },
  { id: '140601001', volume: '14', chapterLv: 'Nauda', chapterDe: 'Geld' },
  { id: '150801001', volume: '15', chapterLv: 'Nauda', chapterDe: 'Geld' },
  { id: '150901001', volume: '15', chapterLv: 'Avoti', chapterDe: '' },
  { id: '151001001', volume: '15', chapterLv: '', chapterDe: '' },
];

test('a chapter is the first four digits of the text ID', () => {
  assert.equal(chapterId(records[0]), '1301');
  assert.equal(chapterId(records[2]), '1406');
});

test('every chapter is one option, and a title that repeats carries the chapter code', () => {
  assert.deepEqual(chapterOptions(records), [
    { id: '1509', lv: 'Avoti', de: 'Avoti' },
    { id: '1301', lv: 'Dievs', de: 'Gott' },
    { id: '1406', lv: 'Nauda (14.06)', de: 'Geld (14.06)' },
    { id: '1508', lv: 'Nauda (15.08)', de: 'Geld (15.08)' },
  ]);
});

test('a link by chapter ID or by title (older links) finds the chapters', () => {
  assert.deepEqual(chapterIdsForValue('1406', records), ['1406']);
  assert.deepEqual(chapterIdsForValue('Dievs', records), ['1301']);
  assert.deepEqual(chapterIdsForValue('Nauda', records).sort(), ['1406', '1508']);
  // A value that names no chapter stays as it is, so that it matches nothing.
  assert.deepEqual(chapterIdsForValue('Nav tādas', records), ['Nav tādas']);
});

test('a record finds its chapter by ID, and a chapter ID finds the chapter as well', () => {
  const chapterOf = chapterLookup(records);
  assert.equal(chapterOf({ id: '140601099' }).lv, 'Nauda (14.06)');
  assert.equal(chapterOf({ id: '150801001' }).lv, 'Nauda (15.08)');
  assert.equal(chapterOf({ id: '1301' }).de, 'Gott');
  // A text without a chapter title, or of a chapter nobody knows, has no chapter.
  assert.equal(chapterOf({ id: '151001001' }), undefined);
  assert.equal(chapterOf({ id: '999901001' }), undefined);
});
