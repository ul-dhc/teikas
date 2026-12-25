import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The themes page is built in Latvian. Text that only the script wrote left a hole in the first
// frame: the volume badge ("13. sējums") was an empty pill until the page had loaded.
const html = readFileSync('build/temas/index.html', 'utf8');
const dictionary = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));

const badges = [...html.matchAll(/<span\b[^>]*\bdata-volume-label\b[^>]*>([\s\S]*?)<\/span>/g)].map(
  (match) => match[1].trim(),
);

test('every volume badge of the built themes page already has its text', () => {
  assert.ok(badges.length > 0, 'the page has volume badges');
  assert.deepEqual(
    badges.filter((text) => text === ''),
    [],
    'no badge is empty',
  );
});

test('the text of a badge is the Latvian string of the dictionary, with the volume number', () => {
  const lv = dictionary['themes.volume'].lv;
  assert.ok(lv.includes('{value}'));
  const pattern = new RegExp(`^${lv.replace('{value}', '(\\d+)')}$`);
  assert.deepEqual(
    badges.filter((text) => !pattern.test(text)),
    [],
  );
});

test('each badge shows the volume of its own theme', () => {
  const cards = [...html.matchAll(/<details\b[^>]*\bdata-volume="(\d+)"[\s\S]*?<\/details>/g)];
  assert.ok(cards.length > 0, 'the page has theme cards with a volume');
  for (const [card, volume] of cards) {
    const badge = card.match(/<span\b[^>]*\bdata-volume-label\b[^>]*>([\s\S]*?)<\/span>/);
    assert.ok(badge, 'the card has a badge');
    assert.equal(badge[1].trim(), dictionary['themes.volume'].lv.replace('{value}', volume));
  }
});

test('the script still writes the badge in the language of the reader', () => {
  const page = readFileSync('src/pages/temas/index.astro', 'utf8');
  assert.match(page, /data-volume-label[\s\S]{0,200}textContent\s*=\s*tr\(\s*'themes\.volume'/);
});
