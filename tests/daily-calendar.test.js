import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('build/index.html', 'utf8');

test('the date box of the daily legend holds a date field that ends today', () => {
  const box = html.match(/<div class="daily-icon".*?<\/div>/s)?.[0] ?? '';
  const field = box.match(/<input[^>]*data-daily-date[^>]*>/)?.[0] ?? '';
  assert.match(field, /type="date"/);
  const today = field.match(/ value="(\d{4}-\d{2}-\d{2})"/)?.[1];
  assert.ok(today);
  assert.ok(field.includes(`max="${today}"`));
  assert.ok(box.includes(`<time datetime="${today}"`));
});

// The label of the date card is "Šodien" for today and "Dienas teika" for any other date. The card had a
// fixed width of 176px, so "Dienas teika" (and "Sage des Tages", "Legend of the day") did not fit and was
// wrapped into two lines; the text block then grew taller and the calendar icon next to it jumped up when
// another date was chosen. Now both labels are always in the card, in one grid cell, and only one is shown:
// the card is as wide as the longer label, in every language and text size, and nothing moves on a date change.
const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const polish = withoutComments(readFileSync('src/styles/polish.css', 'utf8'));
const icons = withoutComments(readFileSync('src/styles/icons.css', 'utf8'));
const rulesOf = (css, selector) =>
  [...css.matchAll(/(^|\n)\s*([^{}@]+)\{([^{}]*)\}/g)]
    .filter(([, , sel]) =>
      sel
        .split(',')
        .map((part) => part.trim())
        .includes(selector),
    )
    .map(([, , , body]) => body);

test('the date card holds both labels, each with its own translation key', () => {
  const box = html.match(/<div class="daily-icon"[^>]*>.*?<\/div>/s)?.[0] ?? '';
  assert.match(box, /data-day="today"/);
  for (const [name, key] of [
    ['today', 'daily.today'],
    ['other', 'daily.legend'],
  ]) {
    const label = box.match(
      new RegExp(
        `<span class="calendar-label calendar-label--${name}" data-i18n="${key}">([^<]*)</span>`,
      ),
    );
    assert.ok(label, `${name} label with ${key}`);
    assert.equal(label[1], ui[key].lv, `${key} text matches the Latvian dictionary`);
  }
});

test('the labels share one grid cell, never wrap, and CSS shows the one for the chosen date', () => {
  const label = rulesOf(icons, '.daily-icon .calendar-label').join('\n');
  assert.match(label, /grid-area:\s*1\s*\/\s*2/);
  assert.match(label, /white-space:\s*nowrap/);
  assert.match(
    rulesOf(icons, ".daily-icon[data-day='today'] .calendar-label--other").join(''),
    /visibility:\s*hidden/,
  );
  assert.match(
    rulesOf(icons, ".daily-icon[data-day='other'] .calendar-label--today").join(''),
    /visibility:\s*hidden/,
  );
  assert.match(rulesOf(icons, '.daily-icon time').join(''), /grid-area:\s*2\s*\/\s*2/);
  // The icon is centred against the text, so it stays put even if the text block changes its height.
  assert.match(rulesOf(icons, '.daily-icon .calendar-mark').join(''), /align-self:\s*center/);
});

test('the date card has no fixed width that a longer label could overflow', () => {
  for (const css of [polish, icons])
    for (const body of rulesOf(css, '.daily-icon'))
      assert.ok(!/(^|[;\s])width\s*:/.test(body), '.daily-icon must not set a width');
  const section = rulesOf(polish, '.daily-section').join('\n');
  assert.ok(
    !/grid-template-columns/.test(section),
    'the layout of the section is not a grid with fixed columns',
  );
  assert.match(
    section,
    /flex-wrap:\s*wrap/,
    'the legend goes under the card when it has too little room',
  );
  assert.match(rulesOf(polish, '.daily-legend').join(''), /flex:\s*1 1 20rem/);
});

test('the script switches the card by data-day and no longer rewrites the label text', () => {
  const page = readFileSync('src/pages/index.astro', 'utf8');
  assert.match(page, /elements\.icon\.dataset\.day = isToday \? 'today' : 'other'/);
  assert.ok(!/\.calendar-label'\)/.test(page), 'the label elements are not looked up or rewritten');
});
