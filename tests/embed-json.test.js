import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { embedJson } from '../src/lib/embed-json.js';

const astroFiles = readdirSync('src', { recursive: true })
  .filter((file) => file.endsWith('.astro'))
  .map((file) => join('src', file));
test('embedded JSON cannot close its script element and round-trips', () => {
  const value = { text: '</script><script>alert(1)</script><!-- "ā" & \\ \u2028' };
  assert.ok(!embedJson(value).includes('<'));
  assert.deepEqual(JSON.parse(embedJson(value)), value);
});
test('every JSON script element in the templates uses the shared helper', () => {
  let count = 0;
  for (const file of astroFiles)
    for (const [tag] of readFileSync(file, 'utf8').matchAll(
      /<script\s[^>]*type="application\/(?:ld\+)?json"[\s\S]*?\/>/g,
    )) {
      count++;
      assert.match(tag, /set:html=\{embedJson\(/, `${file}: ${tag}`);
    }
  assert.ok(count >= 7, `found ${count}`);
});
test('JSON elements in the built pages parse and contain no raw <', () => {
  for (const page of ['', 'karte/', 'dati/', 'personas/', 'teksti/', 'stats/']) {
    const html = readFileSync(`build/${page}index.html`, 'utf8');
    const elements = [
      ...html.matchAll(
        /<script\s[^>]*type="application\/(?:ld\+)?json"[^>]*>([\s\S]*?)<\/script>/g,
      ),
    ];
    assert.ok(elements.length >= 2, page);
    for (const [, json] of elements) {
      assert.ok(!json.includes('<'), page);
      JSON.parse(json);
    }
  }
});
