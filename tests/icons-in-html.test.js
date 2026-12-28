import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// The pages write icons as `<i data-lucide="name"></i>`; the build has to turn each of them into
// its svg (src/middleware.ts), so that the first frame already shows the icons and no hole is
// left until the scripts have run.
const placeholder = /<i\b[^>]*\bdata-lucide\b/;
const withoutCode = (html) =>
  html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');

const folders = (name) =>
  readdirSync(`build/${name}`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${name}/${entry.name}/index.html`);
const every = (list, step) => list.filter((_, index) => index % step === 0);

const pages = [
  'index.html',
  '404.html',
  'teksti/index.html',
  'temas/index.html',
  'personas/index.html',
  'dati/index.html',
  'karte/index.html',
  'stats/index.html',
  'par-projektu/index.html',
  // Every 100th page of each kind of the large sets: they are made by the same layout.
  ...every(folders('teksti'), 100),
  ...every(folders('teikas'), 100),
  ...every(folders('personas'), 100),
];

test('no icon placeholder is left in the HTML of the built pages', () => {
  const left = pages.filter((page) =>
    placeholder.test(withoutCode(readFileSync(`build/${page}`, 'utf8'))),
  );
  assert.deepEqual(left, []);
});

test('icons that only the pages write are svg in the HTML, with the attributes of lucide', () => {
  const expected = {
    'teksti/index.html': ['check', 'chevron-down', 'arrow-up-down', 'sliders-horizontal'],
    'temas/index.html': ['network', 'map-pin', 'list', 'chart-no-axes-column'],
    'karte/index.html': ['info', 'settings-2', 'external-link'],
  };
  for (const [page, names] of Object.entries(expected)) {
    const html = withoutCode(readFileSync(`build/${page}`, 'utf8'));
    for (const name of names) {
      const svg = new RegExp(
        `<svg [^>]*data-lucide="${name}"[^>]*class="lucide lucide-${name}[ "]`,
      );
      assert.ok(svg.test(html), `${page}: ${name}`);
    }
  }
});

test('only html is rewritten: data files keep their bytes', () => {
  const index = readFileSync('build/search-index.json', 'utf8');
  assert.doesNotThrow(() => JSON.parse(index));
  assert.ok(!index.includes('<svg'));
});
