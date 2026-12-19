import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('build/dati/index.html', 'utf8');
const tagsOf = (name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))];

test('the data page carries its styles in the HTML, switched off until the script picks the tab', () => {
  const styles = tagsOf('style').filter((tag) => tag[0].includes('data-data-modes'));
  assert.deepEqual(
    styles.map((tag) => tag[0].match(/data-data-modes="([^"]*)"/)[1]),
    ['network', 'overview', 'overview', 'legend', 'network overview legend'],
    'the order is the cascade order: a later set overrides an earlier one',
  );
  for (const tag of styles) assert.ok(tag[0].includes('media="not all"'), tag[0]);
  // They come after the layout's stylesheet (so they keep their place in the cascade) and before
  // the page, and the script that switches them on follows them.
  const layoutSheet = html.indexOf('<link rel="stylesheet" href="/teikas/_astro/BaseLayout.');
  const firstStyle = html.indexOf('data-data-modes');
  const switcher = html.indexOf('style[data-data-modes]');
  assert.ok(layoutSheet > 0 && layoutSheet < firstStyle, 'after the layout stylesheet');
  assert.ok(firstStyle < switcher && switcher < html.indexOf('class="site-header"'));
});

test('the loader switches styles instead of fetching and injecting them after the page', () => {
  const loader = readFileSync('src/scripts/data-page.ts', 'utf8');
  assert.ok(!/\.css\?inline/.test(loader), 'no stylesheet is imported by the script');
  assert.ok(!/document\.head\.append/.test(loader), 'no stylesheet is added by the script');
  assert.ok(loader.includes('style[data-data-modes]'));
});

test('what the first frame shows is final: tab icons, header icons and the help link text', () => {
  const frame = html.slice(0, html.indexOf('id="ml-data"'));
  for (const name of ['network', 'chart-no-axes-column', 'info', 'minus', 'plus', 'moon', 'menu']) {
    assert.ok(frame.includes(`<svg `) && frame.includes(`data-lucide="${name}"`), name);
  }
  assert.ok(!/<i data-lucide=/.test(frame), 'no empty placeholder is left for the script to fill');
  assert.ok(frame.includes('<span data-network-guide>Palīdzība datu izpētei</span>'));
  assert.ok(!frame.includes('tīkla izpētei'), 'the old text that the script replaced');
});
