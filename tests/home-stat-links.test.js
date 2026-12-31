import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The four figures on the home page look like buttons, so each has to lead to the list it counts.
const html = readFileSync(new URL('../build/index.html', import.meta.url), 'utf8');

test('each home page figure links to its list', () => {
  const links = [
    ...html.matchAll(/<a class="stat" href="([^"]+)"[^>]*>.*?data-i18n="stats\.(\w+)"/gs),
  ].map(([, href, key]) => [key, href]);
  assert.deepEqual(links, [
    ['legends', '/teikas/teksti/'],
    ['collectors', '/teikas/personas/?role=collector'],
    ['narrators', '/teikas/personas/?role=narrator'],
    ['places', '/teikas/karte/?mode=places'],
  ]);
});
