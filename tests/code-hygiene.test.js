// Checks that keep the source tidy after the clean-up: nothing left over, nothing dangling.
// Each test lists every problem it finds, so one failing run shows the whole picture.
//
// The checks read the source files, not the built site, so they run without `npm run build`.
// Where a check cannot be exact (class names built at run time), it errs on the side of
// "found": a failure always means the name really occurs nowhere in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  codeFiles,
  cssSelectors,
  listFiles,
  read,
  repoRoot,
  splitTopLevel,
  withoutBlockComments,
} from './source-files.js';

const stylesheets = listFiles('src', /\.css$/);
const code = codeFiles();
const allCode = code.map(({ text }) => text).join('\n');

// ---------------------------------------------------------------------------------------
// 1. Every source file starts by saying what it is for.
// ---------------------------------------------------------------------------------------

// The first line that is not blank and not part of an `import` / `@import` statement.
const firstLineAfterImports = (text) => {
  const lines = text.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line === '') i++;
    else if (/^(import|@import)\b/.test(line)) {
      // An import may span several lines; it ends at the first line ending in ";".
      while (i < lines.length && !lines[i].trimEnd().endsWith(';')) i++;
      i++;
    } else return line;
  }
  return '';
};

test('every script and stylesheet opens with a comment that says what the file is for', () => {
  const without = listFiles('src', /\.(ts|js|css)$/).filter((file) => {
    const first = firstLineAfterImports(read(file));
    return !(first.startsWith('//') || first.startsWith('/*'));
  });
  assert.deepEqual(
    without,
    [],
    'Add a comment at the top of these files (after the imports) saying what the file is for.',
  );
});

// ---------------------------------------------------------------------------------------
// 2. No file that nothing uses.
// ---------------------------------------------------------------------------------------

const resolveRelative = (fromFile, specifier) => {
  const base = path.join(path.dirname(fromFile), specifier.split('?')[0]);
  const candidates = ['', '.ts', '.js', '.astro', '.css', '.json', '/index.ts', '/index.js'];
  for (const suffix of candidates) {
    const full = path.join(repoRoot, base + suffix);
    if (existsSync(full) && statSync(full).isFile()) return (base + suffix).replaceAll('\\', '/');
  }
  return null;
};

test('every file in src/ is imported or referenced by another file', () => {
  const readers = [
    ...listFiles('src', /\.(ts|js|astro|css)$/),
    ...listFiles('tests', /\.js$/),
    ...listFiles('scripts', /\.(mjs|js)$/),
    'astro.config.mjs',
  ];
  const referenced = new Set();
  for (const file of readers) {
    for (const match of read(file).matchAll(/['"`(](\.{1,2}\/[^'"`)\s]+)['"`)]/g)) {
      const target = resolveRelative(file, match[1]);
      if (target) referenced.add(target);
    }
  }
  // Python scripts name the files they read by their path from the project folder.
  const pythonText = listFiles('scripts', /\.py$/).map(read).join('\n');
  // Pages are reached through their address, not through an import, and Astro loads the
  // middleware by its name.
  const byConvention = (file) => file.startsWith('src/pages/') || file === 'src/middleware.ts';
  const unused = listFiles('src', /^(?!.*\.d\.ts$).*$/).filter(
    (file) => !byConvention(file) && !referenced.has(file) && !pythonText.includes(file),
  );
  assert.deepEqual(unused, [], 'Nothing imports or links to these files. Delete them or use them.');
});

// ---------------------------------------------------------------------------------------
// 3. CSS custom properties: every one that is set is read, and every one that is read is set.
// ---------------------------------------------------------------------------------------

// Names built at run time, such as `--map-spectrum-${name}-${tone}`, become patterns.
const dynamicPatterns = [...allCode.matchAll(/--[\w-]*(?:\$\{[^}]*\}[\w-]*)+/g)].map(
  ([template]) =>
    new RegExp(
      `^${template
        .split(/\$\{[^}]*\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[\\w-]+')}$`,
    ),
);
// A string such as '--network-' followed by `+` is the start of a name built at run time.
for (const [, prefix] of allCode.matchAll(/['"`](--[\w-]+-)['"`]\s*\+/g)) {
  dynamicPatterns.push(new RegExp(`^${prefix}[\\w-]+$`));
}
const isDynamic = (name) =>
  name.endsWith('-') || dynamicPatterns.some((pattern) => pattern.test(name));

// For each custom property name: the files that set it and the files that read it.
const propertyUses = () => {
  const setBy = new Map();
  const readBy = new Map();
  const note = (map, name, file) => map.set(name, [...(map.get(name) ?? []), file]);
  const sources = [
    ...stylesheets.map((file) => ({ file, text: withoutBlockComments(read(file)) })),
    ...code,
  ];
  for (const { file, text } of sources) {
    for (const m of text.matchAll(/(?<![\w-])(--[A-Za-z][\w-]*)\s*:/g)) note(setBy, m[1], file);
    for (const m of text.matchAll(/var\(\s*(--[A-Za-z][\w-]*)/g)) note(readBy, m[1], file);
    // JavaScript reads and writes them by name: getPropertyValue('--x'), setProperty('--x').
    for (const m of text.matchAll(/['"`](--[A-Za-z][\w-]*)['"`]/g)) {
      note(readBy, m[1], file);
      note(setBy, m[1], file);
    }
  }
  return { setBy, readBy };
};

test('every CSS custom property that is set is read somewhere', () => {
  const { setBy, readBy } = propertyUses();
  const neverRead = [...setBy.keys()].filter((name) => !readBy.has(name) && !isDynamic(name));
  assert.deepEqual(
    neverRead.sort(),
    [],
    'These custom properties are set but no var(...) or script reads them. Remove them.',
  );
});

test('every CSS custom property that is read is also set somewhere', () => {
  const { setBy, readBy } = propertyUses();
  const neverSet = [...readBy.keys()].filter((name) => !setBy.has(name) && !isDynamic(name));
  assert.deepEqual(
    neverSet.sort(),
    [],
    'These custom properties are read but never set, so var(...) falls back or fails silently.',
  );
});

// ---------------------------------------------------------------------------------------
// 4. No CSS selector that needs a class or id that no code can produce.
// ---------------------------------------------------------------------------------------

// Pieces of class names that scripts glue together: `status-${kind}`, 'tab-' + name, `${x}-open`.
const prefixes = new Set();
const suffixes = new Set();
for (const m of allCode.matchAll(/(?<![\w-])([A-Za-z][\w-]*-)\$\{/g)) prefixes.add(m[1]);
for (const m of allCode.matchAll(/([A-Za-z][\w-]*-)['"]\s*\+/g)) prefixes.add(m[1]);
for (const m of allCode.matchAll(/\}(-[A-Za-z][\w-]*)/g)) suffixes.add(m[1]);

const nameExists = (name, corpus) =>
  // Classes that MapLibre and the icon library add on their own.
  /^(maplibregl|lucide|astro)/.test(name) ||
  new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(corpus) ||
  [...prefixes].some((prefix) => name.startsWith(prefix)) ||
  [...suffixes].some((suffix) => name.endsWith(suffix));

const namesIn = (selector) =>
  [...selector.matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)].map((match) => match[1]);

// Class and id names a selector cannot match without. Names inside :not() are ignored, and a
// :is() / :where() / :has() list only counts when every alternative needs a missing name.
const missingNames = (selector, corpus) => {
  let rest = selector.replace(/\[[^\]]*\]/g, '');
  const lists = [];
  for (let again = true; again;) {
    again = false;
    rest = rest.replace(/:(not|is|where|has)\(([^()]*)\)/, (_, kind, body) => {
      again = true;
      if (kind !== 'not') lists.push(body);
      return '';
    });
  }
  const direct = namesIn(rest).filter((name) => !nameExists(name, corpus));
  if (direct.length) return direct;
  for (const list of lists) {
    const alternatives = splitTopLevel(list);
    if (alternatives.every((alt) => namesIn(alt).some((name) => !nameExists(name, corpus)))) {
      return alternatives.flatMap((alt) => namesIn(alt).filter((n) => !nameExists(n, corpus)));
    }
  }
  return [];
};

test('every class and id in a CSS selector is produced by some script or page', () => {
  const problems = [];
  for (const file of stylesheets) {
    for (const { selector } of cssSelectors(read(file))) {
      const missing = missingNames(selector, allCode);
      if (missing.length) problems.push(`${file}: "${selector}" needs ${missing.join(', ')}`);
    }
  }
  assert.deepEqual(problems, [], 'No code creates these names, so the selectors never match.');
});

// ---------------------------------------------------------------------------------------
// 5. Scripts look for elements that exist.
// ---------------------------------------------------------------------------------------

const QUERY =
  /\b(?:querySelector(?:All)?|closest|matches|getElementById)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

test('every class, id and data attribute that a script looks up exists in the markup', () => {
  // Markup and strings of the site, with the lookups themselves cut out. Otherwise the name
  // would always "exist" inside the very call that searches for it.
  const wanted = [];
  const corpus = code
    .map(({ file, text }) =>
      text.replace(QUERY, (call, _quote, selector) => {
        const names = /getElementById/.test(call)
          ? [`#${selector}`]
          : [
              ...[...selector.replace(/\$\{[^}]*\}/g, '').matchAll(/[#.](-?[A-Za-z_][\w-]*)/g)].map(
                (m) => m[0],
              ),
              ...[...selector.matchAll(/\[(data-[\w-]+)/g)].map((m) => `[${m[1]}`),
            ];
        wanted.push(...names.map((name) => ({ file, name })));
        return '';
      }),
    )
    .join('\n');
  const problems = [
    ...new Set(
      wanted
        .filter(({ name }) => !nameExists(name.replace(/^[#.[]/, ''), corpus))
        .map(({ file, name }) => `${file}: looks up ${name}, which nothing creates`),
    ),
  ];
  assert.deepEqual(problems, []);
});

// A script that reacts to `data-x` on a clicked element must find `data-x` in markup made by
// the same module (or in a page / component). The Network and Overview tabs each build their
// own markup, so an attribute renamed in one of them leaves the other's handler dead.
// Known mismatches stay listed here, with the reason, until someone fixes them.
const KNOWN_DEAD_HANDLERS = {
  // src/network/network.ts marks the "copy link" button data-copy-stats; this handler waits
  // for data-share-stats (the name the Overview tab uses), so the button does nothing.
  'src/network/dashboard.ts': ['data-share-stats'],
};

const deadAttributeHandlers = () => {
  const READ = /\b(?:hasAttribute|getAttribute|removeAttribute)\(\s*(['"])([\w-]+)\1\s*\)/g;
  const shared = code.filter(({ file }) => /^src\/(pages|components|layouts)\//.test(file));
  const found = {};
  for (const { file, text } of code) {
    if (shared.some((s) => s.file === file)) continue;
    const sameFolder = code.filter((other) => path.dirname(other.file) === path.dirname(file));
    for (const [, , attribute] of text.matchAll(READ)) {
      if (!attribute.startsWith('data-')) continue;
      const hasMarkup = [...sameFolder, ...shared].some((other) =>
        other.text.replace(READ, '').includes(attribute),
      );
      if (!hasMarkup) (found[file] ??= new Set()).add(attribute);
    }
  }
  return Object.fromEntries(Object.entries(found).map(([file, set]) => [file, [...set].sort()]));
};

test('click handlers only wait for data attributes that their own module sets', () => {
  assert.deepEqual(
    deadAttributeHandlers(),
    KNOWN_DEAD_HANDLERS,
    'A handler checks for a data attribute that no markup next to it sets. Fix the name, or ' +
      'list it in KNOWN_DEAD_HANDLERS with the reason. If a listed one is fixed, delete its entry.',
  );
});
