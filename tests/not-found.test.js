import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('build/404.html', 'utf8');
const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));

test('the 404 page is built where GitHub Pages looks for it, in the site frame, not indexed', () => {
  assert.match(html, /<title>Lapa nav atrasta – Teikas<\/title>/);
  assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
  assert.ok(html.includes('class="site-header"'), 'menu');
  assert.ok(html.includes('data-ui-lang="de"') && html.includes('data-ui-lang="en"'), 'language');
  assert.ok(html.includes('class="site-footer"'), 'footer');
  assert.ok(!readFileSync('build/sitemap.xml', 'utf8').includes('/404'), 'not in the sitemap');
});

test('the 404 page links to the home page and the texts, and works at any depth', () => {
  assert.ok(html.includes('class="button primary" href="/teikas/"'));
  assert.ok(html.includes('class="button" href="/teikas/teksti/"'));
  // It is served for /teikas/teksti/123/ as well as /teikas/xyz/, so no address may be relative.
  const addresses = [...html.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  for (const address of addresses)
    assert.ok(!/^(\.|[a-z0-9_-]+\/)/i.test(address) || /^(https?:|mailto:)/.test(address), address);
});

test('the 404 page texts exist in Latvian, German and English and are really translated', () => {
  for (const key of ['title', 'text', 'address', 'hint'].map((name) => `notFound.${name}`)) {
    const entry = ui[key];
    assert.ok(entry, key);
    for (const lang of ['lv', 'de', 'en']) assert.ok(entry[lang]?.trim(), `${key} ${lang}`);
    assert.equal(new Set([entry.lv, entry.de, entry.en]).size, 3, `${key} differs by language`);
    assert.ok(html.includes(`data-i18n="${key}"`), `${key} is used on the page`);
  }
  assert.ok(html.includes('>Lapa nav atrasta<'), 'Latvian text is the page default');
});
