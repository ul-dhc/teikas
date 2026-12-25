// The themes page (temas/): a theme with a single subsection of its own title is a plain card
// (name, counts and links in one line). Expanding it would only repeat the same name, count and
// links. Run `npm run build` first, like the other tests that read the built site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const build = fileURLToPath(new URL('../build/', import.meta.url));
const page = readFileSync(`${build}temas/index.html`, 'utf8');

const decode = (text) => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"');
const fold = (text) =>
  decode(text)
    .toLocaleLowerCase('lv')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const attribute = (html, name) => html.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';

// Every card of the list, in page order: <details> cards (expandable) and plain cards.
const toc = page.slice(page.indexOf('data-theme-list'), page.indexOf('data-theme-empty'));
const cards = toc
  .split(/(?=<(?:details|div) class="theme-chapter[ "])/)
  .slice(1)
  .map((html) => {
    const plain = html.startsWith('<div');
    const rows = [...html.matchAll(/<li data-theme-section\b[^>]*>/g)].map((row) => ({
      lv: attribute(row[0], 'data-title-lv'),
      de: attribute(row[0], 'data-title-de'),
    }));
    return {
      plain,
      id: attribute(html, 'data-theme-id'),
      lv: attribute(html.match(/<(?:details|div)\b[^>]*>/)[0], 'data-title-lv'),
      de: attribute(html.match(/<(?:details|div)\b[^>]*>/)[0], 'data-title-de'),
      rows,
      html,
    };
  });
const plainCards = cards.filter((card) => card.plain);
const expandable = cards.filter((card) => !card.plain);
const stat = (key) =>
  Number(
    page
      .match(
        new RegExp(
          `<strong[^>]*>([\\d\\s\\u00a0]+)</strong>\\s*<span[^>]*data-i18n="themes\\.${key}"`,
        ),
      )[1]
      .replace(/\D/g, ''),
  );

test('the page lists every theme once, as an expandable or a plain card', () => {
  assert.equal(cards.length, stat('chapters'));
  assert.equal(new Set(cards.map((card) => card.id)).size, cards.length);
  assert.ok(plainCards.length > 0, 'no plain cards: the themes with one subsection are expandable');
  assert.ok(expandable.length > 0);
});

test('no subsection is lost: plain cards stand for their single subsection', () => {
  const rows = expandable.reduce((sum, card) => sum + card.rows.length, 0);
  assert.equal(rows + plainCards.length, stat('sections'));
});

test('an expandable card never has a single subsection that repeats its title', () => {
  const repeated = expandable
    .filter(
      (card) =>
        card.rows.length === 1 &&
        fold(card.rows[0].lv) === fold(card.lv) &&
        fold(card.rows[0].de) === fold(card.de),
    )
    .map((card) => card.lv);
  assert.deepEqual(repeated, []);
  assert.ok(
    expandable.every((card) => card.rows.length >= 1),
    'an expandable card without subsections',
  );
});

test('a plain card has the name, the count and the four links of its theme, and nothing to expand', () => {
  for (const card of plainCards) {
    const name = `theme ${card.id} (${card.lv})`;
    assert.ok(!card.html.includes('<details') && !card.html.includes('<summary'), name);
    assert.equal(card.rows.length, 0, name);
    assert.match(card.html, /<span class="theme-count"/, name);
    const links = [...card.html.matchAll(/<a href="([^"]*)" aria-label="([^"]*)"/g)].map(
      ([, href, label]) => [label, decode(href)],
    );
    assert.deepEqual(
      links.map(([label]) => label),
      ['Teksti', 'Karte', 'Tīkls', 'Datu pārskats'],
      name,
    );
    // The name leads to the texts of the theme, like the icon of the texts.
    const nameLink = card.html.match(/<a class="theme-name" href="([^"]*)"/)?.[1];
    assert.equal(nameLink, links[0][1], name);
    assert.match(links[0][1], new RegExp(`/teksti/\\?section=${card.id}$`), name);
    assert.match(links[1][1], /\/karte\/\?/, name);
    assert.match(links[2][1], /\/dati\/\?type=\d+\.\d+&.*#network$/, name);
    assert.match(links[3][1], /\/dati\/\?type=.*#overview$/, name);
    // The links are named by the theme, so that the icons are not anonymous for a screen reader.
    assert.match(card.html, /<nav [^>]*aria-label="[^"]+"[^>]*data-theme-actions/, name);
  }
});

test('an expandable card keeps the links of its theme and of every subsection', () => {
  for (const card of expandable) {
    const navs = [...card.html.matchAll(/<nav [^>]*>/g)];
    assert.equal(navs.length, 1 + card.rows.length, `theme ${card.id} (${card.lv})`);
    const links = [
      ...card.html.matchAll(/<a href="[^"]*" aria-label="(?:Teksti|Karte|Tīkls|Datu pārskats)"/g),
    ];
    assert.equal(links.length, 4 * navs.length, `theme ${card.id} (${card.lv})`);
  }
});
