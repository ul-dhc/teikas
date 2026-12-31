import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compactCss } from './compact.js';

const css = ['global', 'polish', 'interactions', 'mobile']
  .map((name) => readFileSync(new URL(`../src/styles/${name}.css`, import.meta.url), 'utf8'))
  .join('\n');

const rules = [];
let media = '';
for (const [, query, selectors, body] of compactCss(css).matchAll(
  /(@media[^{]*)\{|([^{}]+)\{([^{}]*)\}|\}/g,
)) {
  if (query) media = query.trim();
  else if (selectors)
    for (const selector of selectors.split(','))
      rules.push({ media, selector: selector.trim(), body });
  else media = '';
}
// classes, attributes and pseudo-classes; these stylesheets use no ids on the cards
const weight = (selector) => (selector.match(/\.[\w-]+|\[[^\]]*\]|:root/g) ?? []).length;

const noSidebar = '@media(max-width:850px)';
const tablet = '@media(min-width:601px) and (max-width:850px)';
const find = (query, view, target) => {
  const selector = `:root .browser[data-view${view}] .result-card.is-expanded ${target}`;
  const rule = rules.find((rule) => rule.media === query && rule.selector === selector);
  assert.ok(rule, `${query} ${selector}`);
  return rule;
};

test('an opened text card below the sidebar layout has the read links above the text, in no extra column', () => {
  assert.match(find(noSidebar, '', '.card-read-actions').body, /grid-column:1\/-1;grid-row:3/);
  assert.match(find(noSidebar, '', '.result-excerpt').body, /grid-row:4/);
  assert.match(find(noSidebar, '', '.card-location').body, /grid-row:5/);
  assert.match(find(noSidebar, '', '.card-people').body, /grid-row:6/);
});

test('between phone and desktop widths the list keeps links and text beside the number', () => {
  const actions = find(tablet, '=list', '.card-read-actions');
  assert.match(actions.body, /grid-column:2;grid-row:2/);
  assert.match(find(tablet, '=list', '.result-excerpt').body, /grid-row:3/);
  // same weight as the general rule, so it has to come later in the stylesheet
  assert.ok(rules.indexOf(actions) > rules.indexOf(find(noSidebar, '', '.card-read-actions')));
});

test('no desktop card rule outranks the placement of the read links', () => {
  const needed = weight(find(noSidebar, '', '.card-read-actions').selector);
  const others = rules.filter(
    (rule) =>
      /\.card-read-actions$/.test(rule.selector) &&
      /grid-(column|row)/.test(rule.body) &&
      !rule.selector.startsWith(':root'),
  );
  assert.ok(others.length > 0);
  for (const rule of others) assert.ok(weight(rule.selector) < needed, rule.selector);
});
