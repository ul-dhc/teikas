import assert from 'node:assert/strict';
import test from 'node:test';
import { csvCell, csvText } from '../src/lib/csv.ts';

// Every CSV download of the site is written by csvText.
test('csv text starts with a byte-order mark and ends its rows with CRLF', () => {
  const text = csvText([
    ['id', 'name'],
    ['1', 'Ķemeri'],
  ]);
  assert.equal(text, '\ufeff"id","name"\r\n"1","Ķemeri"');
});

test('csv cells double their quotes and keep commas and line breaks inside the quotes', () => {
  assert.equal(csvCell('say "hi", twice\nplease'), '"say ""hi"", twice\nplease"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(undefined), '""');
  assert.equal(csvCell(12), '"12"');
});

test('a cell that a spreadsheet would read as a formula is written as text', () => {
  for (const value of ['=1+1', '+1', '-ts', '@SUM(A1)', '\tx', '\rx'])
    assert.equal(csvCell(value), `"'${value}"`, JSON.stringify(value));
  assert.equal(csvCell('Šimiņš, Mārtiņš'), '"Šimiņš, Mārtiņš"');
  assert.equal(csvCell('1891-05'), '"1891-05"');
});
