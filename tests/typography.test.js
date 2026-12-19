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
