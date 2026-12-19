// Helpers shared by the code-quality tests (code-hygiene, size-budget, copy-dictionaries).
// They read the source files of the site, not the built pages.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// Every file below `dir` (a path relative to the repository root) whose name matches `pattern`.
// Paths are returned relative to the repository root with forward slashes, sorted.
export const listFiles = (dir, pattern) => {
  const found = [];
  const visit = (current) => {
    for (const entry of readdirSync(path.join(repoRoot, current), { withFileTypes: true })) {
      const next = `${current}/${entry.name}`;
      if (entry.isDirectory()) visit(next);
      else if (pattern.test(entry.name)) found.push(next);
    }
  };
  visit(dir);
  return found.sort();
};

export const read = (file) => readFileSync(path.join(repoRoot, file), 'utf8');

// Removes comments so that a name mentioned only in a comment does not count as "used".
// `//` inside a string or a URL (`https://...`) is left alone because the character before
// it is a colon, a quote or a backslash.
export const withoutComments = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
    .replace(/<!--[\s\S]*?-->/g, '');

// The script and markup files of the site (everything that can make a class, id or attribute
// exist at run time), as { file, text } with comments removed.
export const codeFiles = () =>
  listFiles('src', /\.(ts|js|astro)$/).map((file) => ({
    file,
    text: withoutComments(read(file)),
  }));

export const withoutBlockComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// Splits "a, b:is(c, d), e" at the commas that are not inside brackets.
export const splitTopLevel = (text) => {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of text) {
    if ('(['.includes(char)) depth++;
    if (')]'.includes(char)) depth--;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  return [...parts, current];
};

// The selectors of every rule in a stylesheet, except those inside @keyframes and @font-face.
// `context` is the chain of enclosing at-rules, for example "@media (max-width: 700px)",
// and is '' for rules at the top level. Spaces are collapsed so equal selectors compare equal.
export const cssSelectors = (css) => {
  const found = [];
  const stack = [];
  let head = '';
  for (const char of withoutBlockComments(css)) {
    if (char === '{') {
      const text = head.trim();
      const inside = stack.filter((open) => open.startsWith('@'));
      if (!text.startsWith('@') && !inside.some((open) => /keyframes|font-face/.test(open))) {
        for (const selector of splitTopLevel(text)) {
          found.push({
            selector: selector.trim().replace(/\s+/g, ' '),
            context: inside.join(' '),
          });
        }
      }
      stack.push(text);
      head = '';
    } else if (char === '}') {
      stack.pop();
      head = '';
    } else if (char === ';') head = '';
    else head += char;
  }
  return found;
};
