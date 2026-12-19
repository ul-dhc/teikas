import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Pages are built in Latvian and translated by a script that runs when the page has loaded.
// A reader of English or German saw Latvian for a moment on every page. The fix has three parts,
// and all of them must stay: the early script marks the page, the style hides it, and the
// translating script removes the mark. These tests read the layout; the browser is the real check.
const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');

test('the early script marks the page as waiting for translation unless the language is Latvian', () => {
  assert.match(layout, /if \(d\.dataset\.uiLang !== 'lv'\) d\.classList\.add\('i18n-pending'\)/);
});

test('while it waits, the content of body is hidden and shown again after 3 seconds at the latest', () => {
  const rule = layout.match(/html\.i18n-pending body > \* \{([^}]*)\}/);
  assert.ok(rule, 'the style for html.i18n-pending must exist');
  assert.match(rule[1], /opacity:\s*0/);
  // Without this, a page whose script fails would stay empty.
  assert.match(rule[1], /animation:\s*i18n-pending-reveal 0s 3s forwards/);
  assert.match(layout, /@keyframes i18n-pending-reveal\s*\{\s*to\s*\{\s*opacity:\s*1/);
});

test('body itself stays visible, so the page background (light or dark) does not flash', () => {
  assert.ok(!/html\.i18n-pending body\s*\{/.test(layout), 'hide the content of body, not body');
});

test('translating the page removes the mark', () => {
  const apply = layout.slice(layout.indexOf('const applyTranslations'));
  assert.match(apply, /doc\.classList\.remove\('i18n-pending'\)/);
});

test('the pressed state of the language buttons moves to the real language without a fade', () => {
  // The buttons are built with LV pressed and have a 0.18 s transition, so the old LV ring was
  // seen fading out on the first painted frames. Transitions are off while the page waits, and
  // the browser must apply the new state before the mark is removed (reading a size forces that).
  const rule = layout.match(/html\.i18n-pending \.mini-switch button \{([^}]*)\}/);
  assert.ok(rule, 'the style for the buttons while the page waits must exist');
  assert.match(rule[1], /transition:\s*none/);
  const apply = layout.slice(layout.indexOf('const applyTranslations'));
  const flush = apply.indexOf(".querySelector('.mini-switch')?.getBoundingClientRect()");
  const remove = apply.indexOf("doc.classList.remove('i18n-pending')");
  assert.ok(flush > 0 && remove > flush, 'flush the style before the mark is removed');
  assert.ok(
    apply.indexOf("setAttribute('aria-pressed'") < flush,
    'and after the pressed state is set',
  );
});

test('the built pages carry the mark logic, so it also reaches the real site', () => {
  const home = readFileSync('build/index.html', 'utf8');
  assert.ok(home.includes("classList.add('i18n-pending')"));
  assert.ok(home.includes('html.i18n-pending body > *'));
  assert.ok(home.includes('html.i18n-pending .mini-switch button'));
});
