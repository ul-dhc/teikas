import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// On the Texts page, with the filters folded, the button "Open filters" has an icon, a text and an
// arrow. Its width was fixed at 128 px and the column at 136 px, but the text depends on the
// language and on the font size (A- / A+), so the icon and the arrow were pressed against the
// edges or came out of the button. The button must be as wide as its content, and the column as
// wide as the button. The browser is the real check; this test keeps the rules that do it.
const css = readFileSync('src/styles/polish.css', 'utf8');

function ruleBody(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `rule not found: ${selector}`);
  return css.slice(start, css.indexOf('}', start));
}

test('the column of the folded filters is as wide as its button', () => {
  const body = ruleBody('.browser-layout.browser.filters-collapsed');
  assert.match(body, /grid-template-columns:\s*max-content minmax\(0, 1fr\)/);
});

test('the folded button is in the flow and as wide as its content', () => {
  const body = ruleBody('.browser-layout.browser.filters-collapsed .browse-filter-collapse');
  assert.match(body, /position:\s*relative/);
  assert.match(body, /width:\s*max-content/);
  // An absolute button would not make the column wider, and a width in px would cut the text.
  assert.ok(!/position:\s*absolute/.test(body));
  assert.ok(!/width:\s*\d+px/.test(body));
});
