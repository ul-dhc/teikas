import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeTranslations } from '../scripts/generate-ui-i18n.mjs';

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
  const merged = mergeTranslations(csv(count, ['', '', '', ''], close), {
    ...current,
    'only.committed': { lv: 'x', de: 'y', en: 'z' },
  });
  assert.deepEqual(merged['a.count'], { lv: count[1], de: count[2], en: count[3] });
  assert.deepEqual(merged['a.close'], { lv: close[1], de: close[2], en: close[3] });
  assert.deepEqual(merged['only.committed'], { lv: 'x', de: 'y', en: 'z' });
});
for (const [name, rows, message] of [
  [
    'markup',
    [['a.close', '<img src=x onerror=alert(1)>', 'Zu', 'Shut']],
    /Row 2, a\.close: lv contains < or >/,
  ],
  [
    'a closing script tag',
    [['a.close', 'Ciet', '</script>', 'Shut']],
    /Row 2, a\.close: de contains < or >/,
  ],
  [
    'a renamed placeholder',
    [['a.count', '{skaits} teikas', '{count} Sagen', '{count} legends']],
    /Row 2, a\.count: lv has placeholders "\{skaits\}", expected "\{count\}"/,
  ],
  [
    'a missing placeholder',
    [['a.count', '{count} teikas', 'Sagen', '{count} legends']],
    /a\.count: de has placeholders "", expected "\{count\}"/,
  ],
  [
    'a placeholder renamed in every language',
    [['a.count', '{n} teikas', '{n} Sagen', '{n} legends']],
    /a\.count: en has placeholders "\{n\}"/,
  ],
  [
    'a placeholder with a space',
    [['a.count', '{count} teikas', '{count } Sagen', '{count} legends']],
    /a\.count: de has a broken placeholder/,
  ],
  [
    'an unclosed placeholder',
    [['a.close', 'Ciet', 'Zu {', 'Shut']],
    /a\.close: de has a broken placeholder/,
  ],
  ['an unknown key', [close, ['a.clsoe', 'Ciet', 'Zu', 'Shut']], /Row 3, a\.clsoe: unknown key/],
  [
    'an inherited property name as key',
    [['constructor', 'Ciet', 'Zu', 'Shut']],
    /constructor: unknown key/,
  ],
  ['a duplicate key', [close, count, close], /Row 4, a\.close: duplicate of row 2/],
  ['blank text', [['a.close', 'Ciet', '  ', 'Shut']], /a\.close: de is blank/],
  ['a missing language', [['a.close', 'Ciet', 'Zu']], /a\.close: en is blank/],
  ['text without a key', [['', 'Ciet', '', '']], /Row 2, \(no key\): text without a key/],
])
  test(`the generator rejects ${name}`, () =>
    assert.throws(() => mergeTranslations(csv(...rows), current), { message }));
test('all problems are reported together', () => {
  assert.throws(
    () => mergeTranslations(csv(['x', 'a', 'b', 'c'], ['a.close', '<', 'Zu', 'Shut']), current),
    (error) => /Row 2, x/.test(error.message) && /Row 3, a\.close/.test(error.message),
  );
});
test('the committed CSV and ui.json pass the same checks', () => {
  const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
  mergeTranslations(readFileSync('translations/ui-translations.csv', 'utf8'), ui);
  mergeTranslations(
    csv(...Object.entries(ui).map(([key, { lv, de, en }]) => [key, lv, de, en])),
    ui,
  );
});
