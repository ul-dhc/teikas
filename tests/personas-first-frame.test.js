import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import uiTranslations from '../src/i18n/ui.json' with { type: 'json' };
import { translateKey } from '../src/lib/ui-text.ts';
import {
  buildProfiles,
  matchPerson,
  personPageSize,
  resultStatusText,
} from '../src/persons/model.js';

// The list of people is drawn by a script that has to wait for the data of all people (1.3 MB in
// the page), and the default order is random, so the rows cannot be in the HTML. Everything else
// that the first frame can show is in the HTML in its final form, and a placeholder stands in for
// the list. Without this the page starts with empty controls and no list, then fills and moves.
const html = readFileSync('build/personas/index.html', 'utf8');
const source = readFileSync('src/pages/personas/index.astro', 'utf8');
const styles = readFileSync('src/styles/persons.css', 'utf8');
const browser = readFileSync('src/persons/browser.ts', 'utf8');
const lv = (key) => translateKey(uiTranslations, 'lv', key);
const squash = (text) => text.replace(/\s+/g, ' ').trim();

test('the texts that do not depend on the state are in the HTML as the script writes them', () => {
  assert.match(
    html,
    new RegExp(`<input [^>]*data-query[^>]*placeholder="${lv('persons.searchPersonOrPlace')}…"`),
  );
  let checked = 0;
  for (const [, key, text] of html.matchAll(
    /<(?:span|option)\b[^>]*\bdata-copy="(\w+)"[^>]*>([^<]*)</g,
  )) {
    assert.equal(squash(text), lv(`persons.${key}`), `data-copy="${key}"`);
    checked += 1;
  }
  assert.ok(checked > 20, 'the sort menu, the sort list and the buttons were found');
});

// The texts that depend on the state: empty in the HTML, with their text in data-first-frame.
const firstFrameTexts = Object.fromEntries(
  [...html.matchAll(/<(\w+) ([^>]*data-first-frame="([^"]*)"[^>]*)><\/\1>/g)].map(
    ([, , attributes, text]) => [
      attributes.match(/data-(person-filter-label="\w+"|result-status|person-sort-label)/)[1],
      text,
    ],
  ),
);

test('the texts of the default state are the ones the script writes into the page', () => {
  const read = (name) => JSON.parse(readFileSync(`teikas_json/${name}.json`, 'utf8'));
  const records = read('legends').map((r) => ({
    ...r,
    chapterLv: r.chapter.lv,
    place: r.placeId,
    collector: r.collectorId,
    narrator: r.narratorId,
  }));
  const profiles = buildProfiles(
    [...read('collectors'), ...read('narrators')].map((p) => ({ ...p, fullname: p.fullName })),
    records,
  );
  const byId = new Map(records.map((r) => [r.id, r]));
  const shown = profiles.filter((p) => matchPerson(p, byId).records.length > 0).length;
  assert.deepEqual(firstFrameTexts, {
    'person-filter-label="theme"': lv('filters.allF'),
    'person-filter-label="place"': lv('filters.allF'),
    'person-filter-label="gender"': lv('persons.all'),
    'result-status': resultStatusText(shown, 'lv', lv('persons.people'), lv('persons.person')),
    'person-sort-label': lv('persons.randomOrder'),
  });
  assert.ok(shown > 1000, 'most people have texts');
  // The page script writes these with the same texts and the same function.
  assert.match(
    browser,
    /resultStatusText\(filtered\.length, language\(\), t\(\)\.people, t\(\)\.person\)/,
  );
  assert.doesNotMatch(browser, /personas ieraksts/);
  assert.match(browser, /allF'\]\[language\(\)\]/);
  assert.match(browser, /size = personPageSize/);
});

// The script at the top of the page, run here against a small stand-in for the page.
const flagScript = html.match(
  /<script>((?:(?!<\/script>)[\s\S])*peopleDefault[\s\S]*?)<\/script>/,
)[1];
function isDefault({ search = '', lang = 'lv' } = {}) {
  const dataset = { uiLang: lang };
  new Function('document', 'location', flagScript)({ documentElement: { dataset } }, { search });
  return 'peopleDefault' in dataset;
}

test('the page is marked as being in its default state only when it really is', () => {
  assert.equal(isDefault(), true);
  for (const options of [
    { search: '?role=narrator' },
    { search: '?sort=name' },
    { search: '?theme=Dievs' },
    { search: '?view=table' },
    { search: '?page=2' },
    { lang: 'de' },
    { lang: 'en' },
  ])
    assert.equal(isDefault(options), false, JSON.stringify(options));
});

test('the styles show the texts and the placeholder only in that state, and only while empty', () => {
  const rule = (selector) =>
    squash(styles.match(new RegExp(`${selector.replace(/[[\]().]/g, '\\$&')} \\{([^}]*)\\}`))[1]);
  assert.equal(
    rule('html[data-people-default] .people-workspace [data-first-frame]:empty::before'),
    'content: attr(data-first-frame);',
  );
  assert.equal(rule('.person-placeholder'), 'display: none;');
  assert.equal(rule('html[data-people-default] .person-placeholder'), 'display: block;');
  assert.equal(Object.keys(firstFrameTexts).length, 5, 'every one of them is an empty element');
});

test('the placeholder has a card for each person of a page and nothing to use', () => {
  const list = html.match(
    /<div data-person-results>([\s\S]*?)<\/div><div class="pagination-row">/,
  )[1];
  assert.match(list, /^<ol [^>]*data-person-placeholder[^>]*aria-hidden="true"/);
  assert.equal(
    list.match(/<li class="result-card person-row person-placeholder-row">/g).length,
    personPageSize,
  );
  assert.doesNotMatch(list, /<a |<button |<input /);
  // The page script draws the list by replacing the content, so the placeholder goes with it.
  assert.match(browser, /el\('\[data-person-results\]'\)\.innerHTML = rows\.length/);
});

test('the script that marks the state comes before everything that the styles switch on', () => {
  const at = (text) => html.indexOf(text);
  assert.ok(at('peopleDefault') > 0);
  assert.ok(at('peopleDefault') < at('class="people-page"'));
  assert.ok(at('peopleDefault') < at('data-first-frame='));
  const tag = html.slice(html.lastIndexOf('<script', at('peopleDefault')), at('peopleDefault'));
  assert.match(tag, /^<script>/, 'neither a module nor deferred');
});

test('the scrollbar keeps its place, so that the page does not move when it appears', () => {
  assert.match(source, /<style is:global>[\s\S]*html \{\s*scrollbar-gutter: stable;\s*\}/);
  assert.match(html, /scrollbar-gutter:\s*stable/);
});
