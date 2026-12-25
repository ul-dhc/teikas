import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import uiTranslations from '../src/i18n/ui.json' with { type: 'json' };
import { translateKey } from '../src/lib/ui-text.ts';

// The filter panel of the list of texts has a download menu ("Lejupielādēt") and a hint under it
// ("Lai lejupielādētu, vispirms veiciet atlasi."). The script used to create both, so in the first
// frames the panel ended after the last filter, and the menu appeared a moment later. Now both are
// in the page, in the state the script leaves them in before anything is chosen. These tests read
// the built page (run `npm run build` first) and the script.
const html = readFileSync('build/teksti/index.html', 'utf8');
const source = readFileSync('src/pages/teksti/index.astro', 'utf8');
const lv = (key) => translateKey(uiTranslations, 'lv', key);
const aside = html.match(
  /<aside class="platform-filter-panel filter-sidebar">([\s\S]*?)<\/aside>/,
)[1];

test('the filter panel ends with the download menu and its hint, in the page', () => {
  const tail = aside.slice(aside.indexOf('<details class="download-menu"'));
  assert.ok(tail.startsWith('<details class="download-menu"'), 'the menu is in the panel');
  assert.ok(
    tail.endsWith('</details><p class="download-hint">' + lv('browser.downloadHint') + '</p>'),
  );
  assert.equal(tail.match(/<p class="download-hint"/g).length, 1);
});

test('the menu is closed and disabled, as the script leaves it before the first selection', () => {
  const menu = aside.match(/<details class="download-menu"[^>]*>/)[0];
  assert.match(menu, /data-has-selection="false"/);
  assert.match(menu, /data-disabled="true"/);
  assert.doesNotMatch(menu, /\sopen\b/);
  const summary = aside
    .slice(aside.indexOf('<details class="download-menu"'))
    .match(/<summary[^>]*>/)[0];
  assert.ok(summary.includes('aria-disabled="true"'));
  assert.ok(summary.includes(`aria-label="${lv('browser.download')}"`));
  for (const format of ['csv', 'txt', 'json'])
    assert.match(
      aside,
      new RegExp(`<button type="button" data-download-format="${format}" disabled>`),
    );
});

test('the texts in the menu are the Latvian ones of the dictionary', () => {
  assert.ok(aside.includes(`<span>${lv('browser.download')}</span>`));
  assert.ok(aside.includes(`<legend>${lv('browser.citation')}</legend>`));
  // The citation choice is hidden and checked for CLARIN-LV, as before.
  assert.match(aside, /<fieldset class="download-citation" hidden>/);
  assert.match(aside, /<input type="radio" name="download-citation" value="clarin" checked>/);
});

test('the script takes the menu from the page and keeps its texts up to date', () => {
  assert.ok(
    !source.includes("document.createElement('details')"),
    'the script no longer builds the menu',
  );
  assert.ok(!source.includes("className = 'download-hint'"), 'nor the hint');
  assert.match(source, /filterSidebar\.querySelector<HTMLDetailsElement>\('\.download-menu'\)!/);
  assert.match(source, /filterSidebar\.querySelector<HTMLElement>\('\.download-hint'\)!/);
  // The same keys as the page uses, so that a language change gives the same texts.
  assert.match(source, /querySelector\('summary span'\)!\.textContent = tr\('browser\.download'\)/);
  assert.match(
    source,
    /querySelector\('\.download-citation legend'\)!\.textContent = tr\('browser\.citation'\)/,
  );
  assert.match(source, /downloadHint\.textContent = tr\('browser\.downloadHint'\)/);
});
