import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = ['global', 'polish', 'interactions', 'mobile']
  .map(name => readFileSync(new URL(`../src/styles/${name}.css`, import.meta.url), 'utf8'))
  .join('\n').replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) =>
  selectors.split(',').map(selector => ({ selector: selector.trim(), body })));
// classes, attributes and pseudo-classes; these stylesheets use no ids on the cards
const weight = selector => (selector.match(/\.[\w-]+|\[[^\]]*\]|:root/g) ?? []).length;

const phoneRule = target => {
  const selector = `:root .browser[data-view] .result-card.is-expanded ${target}`;
  const rule = rules.find(rule => rule.selector === selector);
  assert.ok(rule, selector);
  return rule;
};

test('an opened text card on a phone is one column with the read links above the text', () => {
  assert.match(phoneRule('.card-read-actions').body, /grid-column:1\/-1;grid-row:3/);
  assert.match(phoneRule('.result-excerpt').body, /grid-row:4/);
  assert.match(phoneRule('.card-location').body, /grid-row:5/);
  assert.match(phoneRule('.card-people').body, /grid-row:6/);
});

test('no desktop card rule outranks the phone placement of the read links', () => {
  const phone = weight(phoneRule('.card-read-actions').selector);
  const others = rules.filter(rule => /\.card-read-actions$/.test(rule.selector)
    && /grid-(column|row)/.test(rule.body) && !rule.selector.startsWith(':root'));
  assert.ok(others.length > 0);
  for (const rule of others) assert.ok(weight(rule.selector) < phone, rule.selector);
});
