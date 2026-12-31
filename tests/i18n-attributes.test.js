import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// The layout translates a text by the key in `data-i18n="key"`, and an attribute by the key in
// `data-i18n-<attribute>="key"` (aria-label, placeholder, title, data-tooltip). HTML makes attribute
// names lower case and the script reads them as dataset.i18nAriaLabel and so on, so a name with a
// capital letter (data-i18n-ariaLabel) is never read. A key that is not in ui.json is skipped
// without a message.
const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
const sources = readdirSync('src', { recursive: true })
  .filter((file) => /\.(astro|ts|js)$/.test(file))
  .map((file) => [file, readFileSync(join('src', file), 'utf8')]);
const attributes = sources.flatMap(([file, text]) =>
  [...text.matchAll(/\bdata-i18n(-[A-Za-z-]+)?=(?:"([^"{}]*)"|\{'([^']*)'\})/g)].map((match) => ({
    file,
    name: `data-i18n${match[1] || ''}`,
    key: match[2] ?? match[3],
  })),
);

test('translation attributes are written in lower case, as the browser reads them', () => {
  const wrong = sources.flatMap(([file, text]) =>
    [...text.matchAll(/\bdata-i18n-[a-z-]*[A-Z][A-Za-z-]*(?==)/g)].map((m) => `${file}: ${m[0]}`),
  );
  assert.deepEqual(wrong, []);
});

test('the attributes that name a translation use the four attributes the layout translates', () => {
  const known = new Set(['', '-aria-label', '-placeholder', '-title', '-data-tooltip']);
  const wrong = attributes
    .filter(({ name }) => !known.has(name.slice('data-i18n'.length)))
    .map(({ file, name }) => `${file}: ${name}`);
  assert.deepEqual(wrong, []);
});

test('every literal translation key of a page or script exists in ui.json', () => {
  const missing = attributes
    .filter(({ key }) => key && !(key in ui))
    .map(({ file, name, key }) => `${file}: ${name}="${key}"`);
  assert.deepEqual(missing, []);
});
