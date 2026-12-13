import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The map and the charts were adapted from a Norwegian legend site; none of its wording may remain.
const norwegian =
  /[øæå]|\b(søk|skjul|felles|antall|samlere?|dominerende|boble\w*|kart over|norske|farge|forbindelser)\b/i;

test('the built map page contains no Norwegian text', () => {
  const markup = readFileSync('build/karte/index.html', 'utf8').replace(
    /<script.*?<\/script>/gs,
    '',
  );
  assert.doesNotMatch(markup, norwegian);
  assert.doesNotMatch(markup, />Alle</);
});

test('interface sources contain no Norwegian wording', () => {
  const files = readdirSync('src', { recursive: true }).filter(
    (file) => /\.(astro|ts|js|json)$/.test(file) && !file.startsWith('data'),
  );
  assert.ok(files.length > 20);
  for (const file of files)
    assert.doesNotMatch(
      readFileSync(`src/${file}`, 'utf8'),
      /\b(Søk|Skjul|Felles|Antall|Samler[e]?\b(?=['"<])|Dominerende|Boblestørrelse|Kart over|Norske)\b/,
      file,
    );
});
