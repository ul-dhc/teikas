import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changedTexts, mergeTranslations, summarize } from '../scripts/generate-ui-i18n.mjs';

const current = {
  'a.count': { lv: '{count} teikas', de: '{count} Sagen', en: '{count} legends' },
  'a.close': { lv: 'Aizvērt', de: 'Schließen', en: 'Close' },
};
const cell = (value) => `"${value.replaceAll('"', '""')}"`;
const csv = (...rows) =>
  ['key,lv,de,en', ...rows.map((row) => row.map(cell).join(','))].join('\r\n') + '\r\n';
const count = ['a.count', 'Kopā {count}', 'Gesamt {count}', '{count} in total'],
  close = ['a.close', 'Vērt ciet', 'Zu, "bitte" & danke', 'Shut\nit'];

test('valid sheet rows replace the committed texts and other entries stay', () => {
  const { translations, skipped } = mergeTranslations(csv(count, ['', '', '', ''], close), {
    ...current,
    'only.committed': { lv: 'x', de: 'y', en: 'z' },
  });
  assert.deepEqual(translations['a.count'], { lv: count[1], de: count[2], en: count[3] });
  assert.deepEqual(translations['a.close'], { lv: close[1], de: close[2], en: close[3] });
  assert.deepEqual(translations['only.committed'], { lv: 'x', de: 'y', en: 'z' });
  assert.deepEqual(skipped, []);
});

// A row whose texts cannot be used yet is left out: the committed text stays and the row is reported.
// The row before it is complete and shows that the rows around a skipped one are still used.
for (const [name, row, problem] of [
  ['markup', ['a.close', '<img src=x onerror=alert(1)>', 'Zu', 'Shut'], 'lv contains < or >'],
  ['a closing script tag', ['a.close', 'Ciet', '</script>', 'Shut'], 'de contains < or >'],
  [
    'a renamed placeholder',
    ['a.count', '{skaits} teikas', '{count} Sagen', '{count} legends'],
    'lv has placeholders "{skaits}", expected "{count}"',
  ],
  [
    'a missing placeholder',
    ['a.count', '{count} teikas', 'Sagen', '{count} legends'],
    'de has placeholders "", expected "{count}"',
  ],
  [
    'a placeholder renamed in every language',
    ['a.count', '{n} teikas', '{n} Sagen', '{n} legends'],
    'en has placeholders "{n}"',
  ],
  [
    'a placeholder with a space',
    ['a.count', '{count} teikas', '{count } Sagen', '{count} legends'],
    'de has a broken placeholder',
  ],
  ['an unclosed placeholder', ['a.close', 'Ciet', 'Zu {', 'Shut'], 'de has a broken placeholder'],
  ['blank text', ['a.close', 'Ciet', '  ', 'Shut'], 'de is blank'],
  ['a missing language', ['a.close', 'Ciet', 'Zu'], 'en is blank'],
  ['a row with a key only', ['a.close'], 'lv is blank'],
]) {
  test(`the generator skips a row with ${name} and keeps the committed text`, () => {
    const other = row[0] === 'a.count' ? close : count;
    const { translations, skipped } = mergeTranslations(csv(other, row), current);
    assert.deepEqual(translations[row[0]], current[row[0]]);
    assert.equal(translations[other[0]].lv, other[1]);
    assert.equal(skipped.length, 1);
    assert.equal(skipped[0].row, 3);
    assert.equal(skipped[0].key, row[0]);
    assert.ok(
      skipped[0].problems.some((text) => text.startsWith(problem)),
      skipped[0].problems.join('; '),
    );
  });
}
test('every problem of a skipped row is listed, and every skipped row', () => {
  const { skipped } = mergeTranslations(
    csv(['a.close', '<', '', 'Shut'], ['a.count', 'x', '{count} y', 'z']),
    current,
  );
  assert.deepEqual(
    skipped.map(({ row, key, problems }) => [row, key, problems]),
    [
      [2, 'a.close', ['lv contains < or >', 'de is blank']],
      [
        3,
        'a.count',
        [
          'lv has placeholders "", expected "{count}"',
          'en has placeholders "", expected "{count}"',
        ],
      ],
    ],
  );
});

// A fault in the structure means that the sheet and the code do not match: this stops the build.
for (const [name, rows, message] of [
  ['an unknown key', [close, ['a.clsoe', 'Ciet', 'Zu', 'Shut']], /Row 3, a\.clsoe: unknown key/],
  [
    'an inherited property name as key',
    [['constructor', 'Ciet', 'Zu', 'Shut']],
    /constructor: unknown key/,
  ],
  ['a duplicate key', [close, count, close], /Row 4, a\.close: duplicate of row 2/],
  ['text without a key', [['', 'Ciet', '', '']], /Row 2, \(no key\): text without a key/],
])
  test(`the generator rejects ${name}`, () =>
    assert.throws(() => mergeTranslations(csv(...rows), current), { message }));
test('a duplicate key is a fault of the structure even when its first row was skipped', () => {
  assert.throws(
    () => mergeTranslations(csv(['a.close', '', '', ''], close), current),
    /Row 3, a\.close: duplicate of row 2/,
  );
});
test('all faults of the structure are reported together', () => {
  assert.throws(
    () => mergeTranslations(csv(['x', 'a', 'b', 'c'], close, close), current),
    (error) => /Row 2, x/.test(error.message) && /Row 4, a\.close/.test(error.message),
  );
});
test('the sheet may have more columns to the right, the first four are read', () => {
  const wide = [
    'key,lv,de,en,Remark,Done',
    '"a.close","Vērt ciet","Zu","Shut","check the German","yes"',
    '"a.count","Kopā {count}","Gesamt {count}","{count} in total"',
  ].join('\n');
  const { translations } = mergeTranslations(wide, current);
  assert.deepEqual(translations['a.close'], { lv: 'Vērt ciet', de: 'Zu', en: 'Shut' });
  assert.equal(translations['a.count'].en, '{count} in total');
});
for (const header of ['key,lv,en,de', 'Key,lv,de,en', 'lv,de,en', '<!doctype html>'])
  test(`a first row of "${header}" is not the sheet`, () =>
    assert.throws(() => mergeTranslations(`${header}\n"a.close","x","y","z"\n`, current), {
      message: 'Expected CSV columns: key,lv,de,en',
    }));

test('changedTexts lists the texts that differ, by key and language', () => {
  const after = { ...current, 'a.close': { ...current['a.close'], de: 'Zu' } };
  assert.deepEqual(changedTexts(current, after), [
    { key: 'a.close', language: 'de', before: 'Schließen', after: 'Zu' },
  ]);
  assert.deepEqual(changedTexts(current, current), []);
});
test('the summary of a run names the changed texts and the skipped rows', () => {
  const changes = [{ key: 'a.close', language: 'de', before: 'Schließen', after: 'A | B\nC' }];
  const text = summarize(changes, [{ row: 4, key: 'a.count', problems: ['de is blank'] }]);
  assert.match(text, /1 texts of the CSV differ/);
  assert.match(text, /\| `a\.close` \| de \| Schließen \| A \\\| B C \|/);
  assert.match(text, /row 4, `a\.count`: de is blank/);
  assert.match(summarize([], []), /gives the same texts as the committed/);
  const many = Array.from({ length: 5 }, (_, i) => ({
    key: `k${i}`,
    language: 'lv',
    before: '',
    after: 'x',
  }));
  assert.match(summarize(many, [], 2), /…and 3 more/);
});

test('the committed CSV and ui.json pass the same checks and give the same texts', () => {
  const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
  const fromCsv = mergeTranslations(readFileSync('translations/ui-translations.csv', 'utf8'), ui);
  assert.deepEqual(fromCsv.skipped, []);
  // A text changed in one of the two files only would be undone by the next deploy.
  assert.deepEqual(fromCsv.translations, ui);
  const exported = csv(...Object.entries(ui).map(([key, { lv, de, en }]) => [key, lv, de, en]));
  assert.deepEqual(mergeTranslations(exported, ui).translations, ui);
});
