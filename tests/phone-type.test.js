import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// On a phone (up to 600px) the text that people read and tap is not smaller than a caption. The
// recommendations of Apple (body 17 pt, footnote 13 pt), Material (body 14-16 sp) and the web
// accessibility guides (16 px for body text) are the reason; iOS also zooms the page when a field
// with text under 16 px gets focus. The numbers are checked here in the sources and in the built
// stylesheet; the sizes in the browser (every text on 9 pages, every field) were measured when
// this was made.
const PHONE = '@media (max-width: 600px)';
const mobile = readFileSync('src/styles/mobile.css', 'utf8');
const temas = readFileSync('src/pages/temas/index.astro', 'utf8');
const scale = readFileSync('src/styles/type-scale.css', 'utf8');
const phoneBlock = (text) => {
  const start = text.lastIndexOf(PHONE);
  assert.ok(start >= 0, `a ${PHONE} block must exist`);
  let depth = 0;
  for (let i = text.indexOf('{', start); i < text.length; i++) {
    if (text[i] === '{') depth++;
    if (text[i] === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  throw new Error('the block is not closed');
};
const squash = (text) => text.replace(/\s+/g, ' ');

test('all phone sizes use the same breakpoint, 600px', () => {
  for (const [name, text] of [
    ['type-scale.css', scale],
    ['mobile.css', mobile],
    ['temas page', temas],
  ]) {
    assert.ok(text.includes(PHONE), `${name} has a block for ${PHONE}`);
  }
});

test('every field on a phone is 16 px, so that iOS does not zoom into it', () => {
  const block = squash(phoneBlock(mobile));
  const rule = block.match(
    /:root :is\( ?input:not\(([^)]*)\), select, textarea ?\) \{ font-size: var\(--text-md\); \}/,
  );
  assert.ok(rule, 'one rule sets font-size: var(--text-md) on input, select and textarea');
  // Only the fields without text are left out.
  for (const type of ['checkbox', 'radio', 'range', 'file', 'hidden']) {
    assert.ok(rule[1].includes(`[type='${type}']`), `${type} is left out`);
  }
  assert.ok(
    !/type='(text|search|number|url|date|email)'/.test(rule[1]),
    'text fields are not left out',
  );
});

test('the list of texts shows its titles at 16 px and its excerpts at 14 px on a phone', () => {
  const block = squash(phoneBlock(mobile));
  assert.match(
    block,
    /\.browser\[data-view='list'\] \.result-card h2 \{ font-size: var\(--text-md\); \}/,
  );
  assert.match(
    block,
    /\.browser\[data-view='list'\] \.result-excerpt \{ font-size: var\(--text-sm\); \}/,
  );
});

test('the themes page gives the section names and the sort list 16 px on a phone', () => {
  const block = squash(phoneBlock(temas));
  assert.match(block, /\.section-name, \.themes-sort select \{ font-size: var\(--text-md\); \}/);
});

test('a filter of the data page keeps its value inside the button on a phone', () => {
  // The 13 px caption is 10 px wider than the 12 px one, and in a button of 208 px (the narrowest
  // phone, 320 px) the value shrank to 5 px and was cut off. A gap of 6 px instead of 12 px gives
  // the room back (measured: 4 px left over at 320 px in Latvian, the longest caption).
  const block = squash(phoneBlock(mobile));
  assert.match(block, /:root \.ml-page \.ml-select-trigger \{ gap: 6px; \}/);
});

test('the built stylesheet carries the phone sizes', () => {
  const css = readdirSync('build/_astro')
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join('build/_astro', name), 'utf8'))
    .join('\n');
  // The minifier writes the media query as (width<=600px) and joins rules that have the same body,
  // so only the parts that cannot change are looked for. ok() keeps a failure from printing the CSS.
  const phone = '@media \\((?:max-width:|width<=)600px\\)\\{';
  const found = (pattern, name) =>
    assert.ok(new RegExp(pattern).test(css), `${name} is in the build`);
  found(`${phone}:root\\{--text-xs:\\.8125rem\\}\\}`, 'the 13 px caption step');
  found(`${phone}:root :is\\(input:not\\([^)]*\\),select,textarea\\)`, 'the 16 px fields');
  found(
    `${phone}[^@]*:root \\.ml-page \\.ml-select-trigger\\{gap:6px\\}\\}`,
    'the closer filter parts',
  );
  found(
    '\\.browser\\[data-view=list\\] \\.result-excerpt\\{font-size:var\\(--text-sm\\)\\}',
    'the 14 px excerpts',
  );
});
