import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
const html = readFileSync('build/karte/index.html', 'utf8');

// The markup's fallback text is Norwegian in places, so a search field without a key shows it to the user.
test('every map filter search field takes its placeholder from a translation key', () => {
  const fields = [...html.matchAll(/<input[^>]*data-map-filter-search[^>]*>/g)].map(([tag]) => tag);
  assert.equal(fields.length, 6);
  for (const field of fields) {
    const key = field.match(/data-i18n-placeholder="([^"]+)"/)?.[1];
    for (const lang of ['lv', 'de', 'en']) assert.ok(ui[key]?.[lang], `${field} ${lang}`);
  }
});
