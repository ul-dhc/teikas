import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui = JSON.parse(readFileSync(new URL('../src/i18n/ui.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../build/index.html', import.meta.url), 'utf8');
const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
// Without a key the language switch looks a label up by its visible text, which shared words make ambiguous.
test('homepage heading, statistics and daily controls are translated by their own keys', () => {
  const textKeys = [...main.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)].map(([, key, text]) => [
    key,
    text,
  ]);
  for (const key of [
    'home.title',
    'stats.legends',
    'stats.collectors',
    'stats.narrators',
    'stats.places',
  ])
    assert.ok(
      textKeys.some(([used]) => used === key),
      key,
    );
  for (const [key, text] of textKeys) assert.equal(ui[key]?.lv, text.trim(), key);
  const attributeKeys = [...main.matchAll(/<[a-z][^>]*data-i18n-[^>]*>/g)].flatMap(([tag]) =>
    [...tag.matchAll(/ data-i18n-(aria-label|data-tooltip)="([^"]+)"/g)].map(
      ([, attribute, key]) => [key, tag.match(new RegExp(` ${attribute}="([^"]*)"`))?.[1]],
    ),
  );
  for (const key of [
    'daily.navigation',
    'daily.previous',
    'daily.backToToday',
    'daily.next',
    'home.statsLabel',
  ])
    assert.ok(
      attributeKeys.some(([used]) => used === key),
      key,
    );
  for (const [key, value] of attributeKeys) {
    assert.equal(ui[key]?.lv, value, key);
    for (const lang of ['de', 'en']) assert.ok(ui[key][lang], `${key} ${lang}`);
  }
});
test('daily attribution templates keep the person name in every language', () => {
  for (const key of ['daily.toldBy', 'daily.recordedBy'])
    for (const lang of ['lv', 'de', 'en'])
      assert.match(ui[key][lang], /\{name\}/, `${key} ${lang}`);
});
