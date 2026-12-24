import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compactCss } from './compact.js';

// The four counters on the home page ("teikas", "pierakstītāji", "teicēji", "vietas") sit two to
// a row on a phone. Their names must fit in the card in every language and at every text size,
// and the four cards must be the same size.
const sheets = ['global', 'polish', 'responsive-fix', 'interactions', 'palette', 'mobile'];
const rules = [];
for (const name of sheets) {
  const stack = [];
  for (const [, prelude, selectors, body] of compactCss(
    readFileSync(new URL(`../src/styles/${name}.css`, import.meta.url), 'utf8'),
  ).matchAll(/(@[^{;}]*)\{|([^{};@]+)\{([^{}]*)\}|(\})/g)) {
    if (prelude) stack.push(prelude.trim());
    else if (selectors)
      for (const selector of selectors.split(','))
        rules.push({ sheet: name, conditions: stack.join(' '), selector: selector.trim(), body });
    else stack.pop();
  }
}

// classes, attributes, :root and structural pseudo-classes, as in the cascade
const weight = (selector) =>
  (selector.match(/\.[\w-]+|\[[^\]]*\]|:root|:nth-child\([^)]*\)|:hover/g) ?? []).length;
const sizing = /(^|;)(min-height|padding|grid-template-columns):/;
// rules whose selector is a counter card itself, not something inside it
const cards = rules.filter((rule) => /\.stats \.stat(:nth-child\([^)]*\))?$/.test(rule.selector));

test('the counter cards are containers, so their content can follow the card width', () => {
  const rule = rules.find(
    (rule) =>
      rule.sheet === 'mobile' &&
      rule.conditions === '@media(max-width:850px)' &&
      rule.selector === ':root .stats .stat',
  );
  assert.ok(rule);
  assert.match(rule.body, /(^|;)container-type:inline-size/);
});

test('a narrow card stacks icon, number and name, and shrinks the name before it could be cut', () => {
  const inContainer = (target) =>
    rules.find(
      (rule) =>
        rule.sheet === 'mobile' &&
        rule.conditions.endsWith('@container (max-width:calc(8.8rem + 48px))') &&
        rule.selector === `:root .stats .stat${target}`,
    );
  const icon = inContainer('>.lucide');
  const number = inContainer(' strong');
  const name = inContainer(' span');
  assert.ok(icon && number && name);
  assert.match(icon.body, /grid-row:1(;|$)/);
  assert.match(number.body, /grid-column:1\/-1;grid-row:2/);
  assert.match(number.body, /min-width:0/);
  assert.match(name.body, /grid-column:1\/-1;grid-row:3/);
  assert.match(name.body, /font-size:min\(1rem,13\.5cqi\)/);
});

test('on a phone all four cards get the same size, whatever rules the fourth card has of its own', () => {
  const phone = cards.find(
    (rule) =>
      rule.sheet === 'mobile' &&
      rule.conditions === '@media(max-width:600px)' &&
      rule.selector === ':root .stats .stat:nth-child(n)',
  );
  assert.ok(phone);
  assert.match(phone.body, /min-height:104px;padding:1rem;grid-template-columns:38px 1fr/);
  // no other rule that applies on a phone and sizes a card may outrank this one; mobile.css is
  // the last stylesheet, so a rule of equal weight loses to it
  const applies = (rule) => !/min-width|print|hover/.test(rule.conditions);
  const outranking = cards.filter(
    (rule) =>
      rule !== phone &&
      applies(rule) &&
      sizing.test(rule.body) &&
      weight(rule.selector) > weight(phone.selector),
  );
  assert.deepEqual(
    outranking.map((rule) => `${rule.sheet}: ${rule.selector}`),
    [],
  );
});
