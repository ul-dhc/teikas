import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../src/lib/translate.js';

const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
const switchAll = (texts, langs) => {
  const translate = createTranslator(ui),
    nodes = texts.map(([text, key]) => ({ text, key }));
  for (const lang of langs)
    for (const node of nodes)
      node.text = translate(node, 'text', node.text, node.key, lang) ?? node.text;
  return nodes.map((node) => node.text);
};
test('texts shared by several keys return to the original after switching languages', () => {
  const texts = ['Teikas', 'teikas', 'pierakstītāji', 'Teicēji', 'Pierakstītāji', 'Vietas'].map(
    (text) => [text],
  );
  for (const langs of [
    ['de', 'lv'],
    ['en', 'lv'],
    ['de', 'en', 'lv'],
    ['lv', 'en', 'de', 'lv'],
  ])
    assert.deepEqual(
      switchAll(texts, langs),
      texts.map(([text]) => text),
      langs.join(),
    );
});
test('an explicit key wins, also when the page still has an older Latvian text', () => {
  assert.deepEqual(
    switchAll(
      [
        ['Personas', 'nav.persons'],
        ['Vecs teksts', 'home.openBrowser'],
      ],
      ['en'],
    ),
    [ui['nav.persons'].en, ui['home.openBrowser'].en],
  );
});
test('a text changed by a script is looked up again, and unknown or empty text is left alone', () => {
  const translate = createTranslator({
      a: { lv: 'viens', de: 'eins', en: 'one' },
      b: { lv: 'divi', de: 'zwei', en: 'two' },
    }),
    node = {};
  assert.equal(translate(node, 'text', 'viens', undefined, 'de'), 'eins');
  assert.equal(translate(node, 'text', 'divi', undefined, 'de'), 'zwei');
  assert.equal(translate(node, 'text', '3 atlasīti', undefined, 'en'), null);
  assert.equal(translate(node, 'text', '', 'a', 'en'), null);
  assert.equal(translate(node, 'title', 'viens', undefined, 'en'), 'one');
});
// Without a key, an edit of the Latvian cell in the sheet would leave the old text on the page in every language.
test('static interface texts on built pages carry their key', () => {
  const latvian = new Set(Object.values(ui).map((entry) => entry.lv));
  // Set by scripts from their own state, or not interface text on these pages. The rows in a
  // <template> are drawn again by the script of the page, which translates them itself.
  const dynamic = new Set([
    'Teikas',
    'Ieslēgt tumšo režīmu',
    'Sakļaut filtrus',
    'Piespraust teiku',
    'Visas',
    'Visi',
    '–',
    'Deutsch',
    'Saraksts',
    'Pēc ID', // the sort menu shows the sort that is chosen
    // The download menu: the script of the list writes these texts again at every language change.
    'Lejupielādēt',
    'Atsauce',
    'Lai lejupielādētu, vispirms veiciet atlasi.',
  ]);
  for (const page of ['index', 'teksti/index', 'teksti/130101001/index', 'par-projektu/index']) {
    const html = readFileSync(`build/${page}.html`, 'utf8').replace(
      /<(script|style|dialog|template)\b[\s\S]*?<\/\1>/g,
      '',
    );
    for (const [, attributes, text] of html.matchAll(
      /<(?!br\b)\w+((?:\s[^<>]*)?)>\s*([^<>]+?)\s*</g,
    ))
      if (latvian.has(text) && !dynamic.has(text))
        assert.match(attributes, /data-i18n|data-[\w-]*copy|data-title-lang/, `${page}: ${text}`);
  }
});
