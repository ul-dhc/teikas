import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeDisplayDashes } from '../src/lib/typography.js';

test('display typography changes only em dashes and does not mutate archival data', () => {
  const em = String.fromCharCode(0x2014),
    input = {
      text: `A ${em} B – C - D`,
      id: '001',
      nested: [null, 2, { source: `X${em}Y` }],
      url: 'https://example.org/',
    };
  const result = normalizeDisplayDashes(input);
  assert.equal(result.text, 'A – B – C - D');
  assert.equal(result.nested[2].source, 'X–Y');
  assert.equal(input.text, `A ${em} B – C - D`);
  assert.equal(result.id, input.id);
  assert.equal(result.url, input.url);
  assert.equal(result.nested[0], null);
  assert.equal(result.nested[1], 2);
});
test('the displayed corpus has no em dashes while its source remains intact', () => {
  const source = readFileSync('teikas_json/legends.json', 'utf8'),
    em = String.fromCharCode(0x2014);
  assert.ok(source.includes(em));
  const display = normalizeDisplayDashes(JSON.parse(source));
  assert.ok(!JSON.stringify(display).includes(em));
  assert.deepEqual(display, JSON.parse(source.replaceAll(em, '–')));
  assert.equal(readFileSync('teikas_json/legends.json', 'utf8'), source);
});
test('the built site shows no em dash of the corpus: not in the search index, not on a legend page', () => {
  const em = String.fromCharCode(0x2014),
    source = JSON.parse(readFileSync('teikas_json/legends.json', 'utf8')),
    withDash = source.filter((legend) => JSON.stringify(legend).includes(em));
  assert.ok(withDash.length > 10, 'the source has em dashes');
  const searchIndex = readFileSync('build/search-index.json', 'utf8');
  assert.ok(!searchIndex.includes(em), 'search-index.json');
  for (const { id } of withDash.slice(0, 20))
    assert.ok(
      !readFileSync(`build/teksti/${id}/index.html`, 'utf8').includes(em),
      `build/teksti/${id}/`,
    );
  // The day's legend and the list of texts come from the same normalised catalogue.
  assert.ok(!readFileSync('build/daily/0.json', 'utf8').includes(em), 'daily/0.json');
});
