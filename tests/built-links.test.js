// Every address that the built pages point to inside the site must lead to a real file.
// Run `npm run build` first, like the other tests that read the built site.
//
// This is the safety net for moving, renaming or deleting scripts and styles: Astro gives
// them new file names in build/_astro/, and a page that points to one that no longer
// exists would break without any other test noticing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const build = fileURLToPath(new URL('../build/', import.meta.url));
const BASE = '/teikas/';

const filesBelow = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesBelow(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
  );

const pages = filesBelow(build).filter((file) => file.endsWith('.html'));

// An address inside the site, as a path in build/. A folder address ("teksti/") is served from
// the index.html in that folder, and an address without an extension may be a page file.
const existsInBuild = (address) => {
  const relative = decodeURIComponent(address.slice(BASE.length));
  const target = path.join(build, relative);
  return (
    relative === '' ||
    existsSync(path.join(target, 'index.html')) ||
    (existsSync(target) && !relative.endsWith('/')) ||
    existsSync(`${target}.html`)
  );
};

test('the build contains the pages these tests are meant to check', () => {
  assert.ok(pages.length > 7000, `only ${pages.length} pages found in build/. Did the build run?`);
});

test('every link, script, stylesheet and image inside the site points to a file that exists', () => {
  const missing = new Map();
  let checked = 0;
  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    for (const [, address] of html.matchAll(/\b(?:href|src|poster)=["']([^"'#?]+)[^"']*["']/g)) {
      if (!address.startsWith(BASE)) continue;
      checked++;
      if (!existsInBuild(address)) {
        missing.set(address, [...(missing.get(address) ?? []), path.relative(build, page)]);
      }
    }
  }
  assert.ok(checked > 10000, `only ${checked} addresses checked. Did the link pattern change?`);
  const report = [...missing].map(
    ([address, from]) => `${address} (linked from ${from.length} pages, e.g. ${from[0]})`,
  );
  assert.deepEqual(report, []);
});
