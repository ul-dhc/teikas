import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// On a narrow screen (up to 850px) the navigation, the text size buttons and the theme button leave the
// header and go into the menu behind the menu button. The page carries them in the header and the script
// at the end of the page moves them. For about ten frames a phone showed them in the header, the menu
// button was pushed off the screen, and then everything jumped: the header was 4px lower, the language
// buttons moved. The fix has four parts, and all of them must stay: the early script marks the page, the
// style keeps exactly the moved parts out of the header while the mark is there, the moving script removes
// the mark in the same task in which it moves them, and a failing script does not keep the mark for ever.
// These tests read the layout; the browser (first frame against final state) is the real check.
const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
const head = layout.slice(0, layout.indexOf('</head>'));
const markup = layout.slice(
  layout.indexOf('<header class="site-header">'),
  layout.indexOf('</header>'),
);
const script = layout.slice(layout.indexOf('const movable ='));

test('the early script marks the page and takes the mark away after 3 seconds at the latest', () => {
  assert.match(head, /d\.classList\.add\('header-pending'\)/);
  // Without this, a page whose script fails would stay without navigation on a phone.
  assert.match(head, /setTimeout\(\(\) => d\.classList\.remove\('header-pending'\), 3000\)/);
  // It is the script that marks the page, so a reader without scripts gets the header as it was.
  assert.ok(!/<html[^>]*header-pending/.test(layout));
});

test('the moving script takes the mark away right after it has moved the parts', () => {
  assert.match(
    script,
    /compact\.addEventListener\('change', syncHeader\);\s*syncHeader\(\);\s*doc\.classList\.remove\('header-pending'\);/,
  );
});

test('the style keeps out of the header exactly the parts that the script moves, on the same screens', () => {
  const rule = head.match(
    /@media \(max-width: (\d+)px\) \{\s*html\.header-pending([^{]*)\{\s*display:\s*none;\s*\}\s*\}/,
  );
  assert.ok(rule, 'the style for html.header-pending must exist');
  assert.match(script, new RegExp(`matchMedia\\('\\(max-width: ${rule[1]}px\\)'\\)`));
  // `movable` lists variables; each is found in the header by a selector.
  const names = script
    .match(/const movable = \[([^\]]*)\]/)[1]
    .split(',')
    .map((name) => name.trim());
  const selectorOf = (name) =>
    layout.match(
      new RegExp(`const ${name} = header\\.querySelector<HTMLElement>\\('([^']*)'\\)`),
    )[1];
  const selectors = names.map(selectorOf);
  assert.deepEqual(selectors, ['nav', '.font-tools', '.theme-toggle']);
  const hidden = rule[0];
  assert.ok(hidden.includes('.site-header > nav'));
  assert.ok(hidden.includes('.site-header > .header-tools > :is(.font-tools, .theme-toggle)'));
});

test('in the markup these parts are where the style looks for them', () => {
  // The style uses child selectors, so that the parts are hidden in the header only: once they are in the
  // menu they are not matched, whatever the mark.
  const tools = markup.slice(markup.indexOf('<div class="header-tools">'));
  assert.ok(
    markup.indexOf('<nav ') > 0 &&
      markup.indexOf('<nav ') < markup.indexOf('<div class="header-tools">'),
  );
  assert.match(tools, /<div class="font-tools"/);
  assert.match(tools, /class="icon-control theme-toggle"/);
  assert.ok(
    tools.indexOf('<div class="font-tools"') < tools.indexOf('class="mobile-menu-toggle"'),
    'inside the tools, before the menu button',
  );
});

test('the built pages carry the mark logic, so it also reaches the real site', () => {
  for (const file of [
    'build/index.html',
    'build/par-projektu/index.html',
    'build/karte/index.html',
  ]) {
    const page = readFileSync(file, 'utf8');
    assert.ok(page.includes("classList.add('header-pending')"), file);
    assert.ok(page.includes('html.header-pending .site-header > nav'), file);
    assert.ok(page.includes("classList.remove('header-pending')"), file);
  }
});
