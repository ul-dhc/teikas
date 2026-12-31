// The themes page (temas/): the arrow of the sort list is drawn by the page, like the chevrons
// of the sort menu on the texts page. The native arrow sat against the rounded border and the
// browsers do not let it move. The text of the list must not run under the arrow, and the list
// must be as wide as its longest text (the German one is longer than the Latvian one).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = readFileSync(
  fileURLToPath(new URL('../src/pages/temas/index.astro', import.meta.url)),
  'utf8',
);
const css = source.slice(source.indexOf('<style')).replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (selector) => {
  const found = css.match(
    new RegExp(`(?:^|\\s)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g'),
  );
  assert.ok(found, `no rule for ${selector}`);
  return found.map((text) => text.slice(text.indexOf('{') + 1, -1)).join(';');
};
const value = (body, property) =>
  body.match(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+)`))?.[1].trim();
const rem = (text) => Number.parseFloat(text);

test('the native arrow is switched off and the page draws its own', () => {
  assert.equal(value(rule('.themes-sort select'), 'appearance'), 'none');
  const arrow = rule('.themes-sort::after');
  assert.match(value(arrow, 'content'), /^(''|"")$/);
  assert.equal(value(arrow, 'background'), 'currentColor');
  assert.equal(value(arrow, 'pointer-events'), 'none', 'the arrow must not take the click');
  const file = value(arrow, 'mask')?.match(/url\(['"]?([^'")]+)['"]?\)/)?.[1];
  assert.ok(file, 'the arrow is a mask of an svg file');
  assert.ok(
    existsSync(fileURLToPath(new URL(`../src/pages/temas/${file}`, import.meta.url))),
    `${file} does not exist`,
  );
});

test('the arrow is away from the border and the text stops before it', () => {
  const arrow = rule('.themes-sort::after');
  const right = rem(value(arrow, 'right'));
  const width = rem(value(arrow, 'width')) / 16;
  assert.ok(right >= 0.8, 'the arrow is as far from the border as the chevrons of the sort menu');
  const padding = value(rule('.themes-sort select'), 'padding').split(/\s+/);
  assert.equal(padding.length, 4, 'padding is given for every side');
  assert.ok(rem(padding[1]) >= right + width, 'the text of the list would run under the arrow');
});

test('the arrow is centred in the list, which is 40px high like the search field', () => {
  const arrow = rule('.themes-sort::after');
  assert.equal(value(arrow, 'top'), '50%');
  assert.equal(rem(value(arrow, 'margin-top')), -rem(value(arrow, 'height')) / 2);
  assert.equal(value(rule('.themes-sort'), 'position'), 'relative');
  assert.equal(value(rule('.themes-sort select'), 'height'), '40px');
});

test('the list is not cut to a fixed width, so the German text fits', () => {
  assert.doesNotMatch(css, /\.themes-sort select\s*\{[^}]*max-width:\s*[\d.]+rem/);
  assert.equal(value(rule('.themes-sort select'), 'max-width'), '100%');
});
