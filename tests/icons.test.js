// Icons are drawn in the browser by lucide's createIcons (see scripts/icons.ts), which only knows
// the icons listed there. An icon that is used but not listed leaves an empty space on the page
// and logs "icon name was not found" in the console on every load.
//
// The scan reads the source, so it finds icon names written as text in the usual ways below.
// A name put together from several strings cannot be found.
import test from 'node:test';
import assert from 'node:assert/strict';
import { icons } from 'lucide';
import { codeFiles, read } from './source-files.js';

const iconModule = read('src/scripts/icons.ts');

// The names in a list "A, B, C" as written in scripts/icons.ts.
const names = (list) =>
  list
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

const imported = names(iconModule.match(/import \{\s*createIcons,([^}]*)\} from 'lucide'/)[1]);
const registered = names(iconModule.match(/const iconSet = \{([^}]*)\}/)[1]);

// lucide looks an icon up by "circle-plus" -> "CirclePlus" and "settings-2" -> "Settings2".
const pascal = (name) =>
  name.replace(/(^|-)([a-z0-9])/g, (_, _dash, letter) => letter.toUpperCase());

// The text inside the brackets that open just before `start`, up to the matching closing one.
const inside = (text, start, open, close) => {
  let depth = 1;
  let end = start;
  while (end < text.length && depth) {
    if (text[end] === open) depth++;
    if (text[end] === close) depth--;
    end++;
  }
  return text.slice(start, end - 1);
};

// The 'kebab-case' strings that can be the result of an expression: the whole expression, or a
// branch of "condition ? 'a' : 'b'", or an argument. The strings a condition compares with
// (`mode === 'dynamic'`) are not icons and are left out.
const results = (text) =>
  [...text.matchAll(/(?:^|[?:,(])\s*'([a-z][a-z0-9]*(?:-[a-z0-9]+)*)'/g)].map((m) => m[1]);

// The icon names used in the source, with the file that uses them.
// Where a name stands in an icon position it is taken as it is. The arguments of the toolbar
// helpers also hold other words ('off'), so only the real lucide names count there.
const used = () => {
  const found = new Map();
  const add = (name, file) => found.set(name, [...(found.get(name) || []), file]);
  for (const { file, text } of codeFiles()) {
    for (const match of text.matchAll(/data-lucide="([a-z0-9-]+)"/g)) add(match[1], file);
    for (const match of text.matchAll(/data-lucide="\$\{/g))
      results(inside(text, match.index + match[0].length, '{', '}')).forEach((n) => add(n, file));
    for (const match of text.matchAll(/data-lucide=\{/g))
      results(inside(text, match.index + match[0].length, '{', '}')).forEach((n) => add(n, file));
    for (const match of text.matchAll(/\.dataset\.lucide\s*=\s*([^;]+);/g))
      results(match[1]).forEach((n) => add(n, file));
    for (const match of text.matchAll(/\bicon: '([a-z][a-z0-9]*(?:-[a-z0-9]+)*)'/g))
      add(match[1], file);
    for (const match of text.matchAll(/\b(?:toolButton|scalePicker)\(/g))
      results(inside(text, match.index + match[0].length, '(', ')'))
        .filter((n) => icons[pascal(n)])
        .forEach((n) => add(n, file));
  }
  return found;
};

test('the imported icons and the registered icons are the same list', () => {
  assert.ok(imported.length > 20 && registered.length > 20, 'both lists are found');
  assert.deepEqual([...registered].sort(), [...imported].sort());
});

test('every icon the pages and scripts use is registered', () => {
  const missing = [...used()]
    .filter(([name]) => !registered.includes(pascal(name)))
    .map(([name, files]) => `${name} (${[...new Set(files)].join(', ')})`);
  assert.deepEqual(missing, [], 'add these to the import and to iconSet in scripts/icons.ts');
});

test('the scan finds the icons it is meant to find', () => {
  // Guards the test itself: if the way icons are written changes, it must not check nothing.
  const found = new Set(used().keys());
  for (const name of ['calendar-clock', 'circle-plus', 'list-filter', 'chart-scatter', 'map-pin'])
    assert.ok(found.has(name), `${name} is found in the source`);
});
