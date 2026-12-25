// The filters of the Network tab: up to 850px wide they are a drawer over the graph, so they
// start closed there; wider they are a column beside it and start open. When the window crosses
// that width (turning a tablet, DevTools, a resized window) they start over for the new width.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { read } from './source-files.js';
import { compactCss } from './compact.js';

// network.ts imports its neighbours without a file extension, as the site's bundler allows.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(specifier, context, next) {
      try { return await next(specifier, context) } catch (error) {
        if (!specifier.startsWith('.')) throw error
        for (const extension of ['.ts', '.js']) {
          try { return await next(specifier + extension, context) } catch {}
        }
        throw error
      }
    }`),
);

let width = 1280;
globalThis.matchMedia = (query) => ({
  get matches() {
    const max = Number(query.match(/max-width:(\d+)px/)?.[1]);
    return Boolean(max) && width <= max;
  },
});
globalThis.cancelAnimationFrame = () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const { createNetwork } = await import('../src/network/network.ts');

// Draws the workspace the way the dashboard does and tells whether its filters are open.
const filtersOpen = (network) =>
  !/<aside[^>]*ml-network-filters[^>]*\shidden/.test(network.render([], '', false, ''));
const start = (atWidth) => {
  width = atWidth;
  return createNetwork({
    lang: () => 'lv',
    types: [],
    topics: [],
    change() {},
    sync() {},
    metadataLabels: {},
  });
};

test('the filters start open beside the graph and closed as a drawer up to 850px', () => {
  assert.equal(filtersOpen(start(1280)), true);
  assert.equal(filtersOpen(start(851)), true);
  assert.equal(filtersOpen(start(850)), false);
  assert.equal(filtersOpen(start(700)), false);
  assert.equal(filtersOpen(start(375)), false);
});

test('when the window crosses 850px the filters start over for the new width', () => {
  const network = start(1280);
  assert.equal(filtersOpen(network), true);
  width = 700;
  assert.equal(filtersOpen(network), false, 'a narrow window must not keep the drawer open');
  assert.equal(filtersOpen(network), false, 'and it stays so while the width does not change');
  width = 1280;
  assert.equal(filtersOpen(network), true);
  width = 600;
  assert.equal(filtersOpen(network), false);
  width = 800;
  assert.equal(filtersOpen(network), false, 'moving within the drawer widths changes nothing');
});

// The stylesheets are the other half of the rule: they make the filters a drawer, and opaque.
const rulesOf = (file) => {
  const found = [];
  let media = '';
  for (const [, query, selectors, body] of compactCss(read(file)).matchAll(
    /(@media[^{]*)\{|([^{}]+)\{([^{}]*)\}|\}/g,
  )) {
    if (query) media = query.trim();
    else if (selectors)
      for (const selector of selectors.split(','))
        found.push({ media, selector: selector.trim(), body });
    else media = '';
  }
  return found;
};

test('the stylesheets make the filters an opaque drawer from the same width', () => {
  const drawer = rulesOf('src/styles/data-workspace.css').find(
    (rule) => rule.selector === ':root .ml-network-filters' && /position:absolute/.test(rule.body),
  );
  assert.equal(drawer?.media, '@media(max-width:850px)');
  const opaque = rulesOf('src/styles/filter-panels.css').find(
    (rule) =>
      rule.selector === ':root body .ml-data-page .ml-network-filters.platform-filter-panel' &&
      /backdrop-filter:none/.test(rule.body),
  );
  assert.equal(opaque?.media, '@media(max-width:850px)');
});
