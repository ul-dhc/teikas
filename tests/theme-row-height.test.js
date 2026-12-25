import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The themes page (temas/): a card that expands and a plain card (a theme with one subsection) must
// be equally high on a wide screen. The plain card has four 44px links in its row; they used to make it
// about 5px (and with larger text up to 10px) taller than the cards with a chevron. These tests read the
// styles, because the heights come from a few rules that have to agree with each other.
const page = readFileSync('src/pages/temas/index.astro', 'utf8');
const style = page.slice(page.indexOf('<style>'), page.indexOf('</style>'));
const icons = readFileSync('src/styles/icons.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const phone = style.slice(style.indexOf('@media (max-width: 650px)'));
const wide = style.slice(0, style.indexOf('@media (max-width: 650px)'));
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
// The declarations of the rule with exactly this selector.
const rule = (css, selector) =>
  strip(css).match(
    new RegExp(`(?:^|[}\\s])${selector.replace(/[.>]/g, '\\$&')}\\s*\\{([^}]*)\\}`),
  )?.[1];
const value = (declarations, property) =>
  declarations?.match(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+);`))?.[1].trim();

test('the links of a plain card do not add to the height of its row', () => {
  const linkHeight = Number(
    value(rule(icons, '.exploration-actions a'), 'height').replace('px', ''),
  );
  assert.equal(linkHeight, 44);
  const actions = rule(wide, '.theme-head .theme-actions');
  // Half of the link height off on each side: the margin box of the links is as high as nothing.
  assert.equal(value(actions, 'margin-block'), `-${linkHeight / 2}px`);
});

test('a plain card and a card that expands have the same minimum height and padding above and below', () => {
  const summary = rule(wide, '.theme-chapter > summary');
  const head = rule(wide, '.theme-head');
  assert.equal(value(head, 'min-height'), value(summary, 'min-height'));
  const vertical = (declarations) => value(declarations, 'padding').split(/\s+/);
  assert.equal(vertical(head)[0], vertical(summary)[0]);
  assert.equal(
    vertical(head)[2] ?? vertical(head)[0],
    vertical(summary)[2] ?? vertical(summary)[0],
  );
});

test('on a phone the links have a row of their own and keep their margin', () => {
  // The negative margin is only for the one-line layout. In the grid of a phone the links are
  // a row below the counts, and a negative margin would pull that row over the counts.
  assert.equal(value(rule(phone, '.theme-head .theme-actions'), 'margin-block'), '0');
  assert.match(rule(phone, '.theme-head'), /display:\s*grid/);
});
