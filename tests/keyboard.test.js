import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { arrangeAround, nextNode } from '../src/network/node-focus.js';
import { compactCode } from './compact.js';

const names = ['Āboliņa', 'Bērziņš', 'Cēsis', 'Čakste', 'Cukurs'];
test('arrow keys, Home and End reach every node of the graph', () => {
  let at = 0;
  const seen = [at];
  for (let i = 0; i < 4; i++) seen.push((at = nextNode('ArrowRight', at, names)));
  assert.deepEqual(seen, [0, 1, 2, 3, 4]);
  assert.equal(nextNode('ArrowDown', 4, names), 0);
  assert.equal(nextNode('ArrowUp', 0, names), 4);
  assert.equal(nextNode('End', 0, names), 4);
  assert.equal(nextNode('Home', 3, names), 0);
  assert.equal(nextNode('Tab', 0, names), -1);
  assert.equal(nextNode('ArrowRight', 0, []), -1);
});
test('typing finds a node by name, and repeating a letter goes through the matches', () => {
  assert.equal(nextNode('b', 0, names, 'b'), 1);
  assert.equal(nextNode('e', 1, names, 'be'), 1);
  assert.equal(nextNode('u', 2, names, 'cu'), 4);
  assert.equal(nextNode('c', 0, names, 'c'), 2);
  assert.equal(nextNode('c', 2, names, 'cc'), 3);
  assert.equal(nextNode('c', 3, names, 'ccc'), 4);
  assert.equal(nextNode('c', 4, names, 'cccc'), 2);
  assert.equal(nextNode('x', 0, names, 'x'), -1);
});
test('nodes are reordered without moving the focused one', () => {
  const parent = [],
    moved = new Set();
  const place = (node, target, after) => {
    moved.add(node.id);
    parent.splice(parent.indexOf(node), 1);
    parent.splice(parent.indexOf(target) + after, 0, node);
  };
  const nodes = [0, 1, 2, 3, 4, 5].map((id) => ({
    id,
    get previousElementSibling() {
      return parent[parent.indexOf(this) - 1] ?? null;
    },
    get nextElementSibling() {
      return parent[parent.indexOf(this) + 1] ?? null;
    },
    before(node) {
      place(node, this, 0);
    },
    after(node) {
      place(node, this, 1);
    },
  }));
  for (const order of [
    [5, 4, 3, 2, 1, 0],
    [2, 0, 5, 1, 4, 3],
    [0, 1, 2, 3, 4, 5],
  ])
    for (const keep of [null, ...nodes]) {
      parent.splice(0, parent.length, ...nodes);
      moved.clear();
      arrangeAround(
        order.map((id) => nodes[id]),
        keep,
      );
      assert.deepEqual(
        parent.map((node) => node.id),
        order,
      );
      if (keep) assert.equal(moved.has(keep.id), false);
      moved.clear();
      arrangeAround(
        order.map((id) => nodes[id]),
        keep,
      );
      assert.equal(moved.size, 0);
    }
});

// The real renderer on the built corpus; only the screen is missing.
const html = readFileSync(new URL('../build/dati/index.html', import.meta.url), 'utf8'),
  data = JSON.parse(html.match(/id="ml-data"[^>]*>(.*?)<\/script>/s)[1]);
registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith('.') &&
    context.parentURL &&
    existsSync(new URL(specifier + '.ts', context.parentURL))
      ? next(specifier + '.ts', context)
      : next(specifier, context),
});
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  cancelAnimationFrame() {},
});
const { createNetwork } = await import('../src/network/network.ts'),
  { flattenTypes } = await import('../src/network/statistics.js');
const rows = flattenTypes(data.types);
const draw = (query = '', lang = 'lv') => {
  const network = createNetwork({
    types: data.types,
    topics: data.topics,
    metadataLabels: data.metadataLabels,
    lang: () => lang,
    change() {},
    sync() {},
  });
  network.read(new URLSearchParams(query));
  return network.render(rows, '');
};
const nodesOf = (markup) =>
  [...markup.matchAll(/<g [^>]*class="ml-network-node [^>]*>/g)].map((match) => match[0]);
test('the graph is a single tab stop, on the selected node when there is one', () => {
  // The start view shows only the strongest nodes; "nodes=10000" is the option "all".
  const first = nodesOf(draw());
  assert.ok(first.length > 1);
  assert.equal(first.filter((node) => node.includes('tabindex="0"')).length, 1);
  const all = nodesOf(draw('nodes=10000'));
  assert.ok(all.length > 1400);
  assert.equal(all.filter((node) => node.includes('tabindex="0"')).length, 1);
  const selected = nodesOf(
    draw(
      'nodes=10000&connection=' +
        encodeURIComponent(JSON.stringify({ kind: 'node', field: 'topic', value: '13' })),
    ),
  );
  const stop = selected.filter((node) => node.includes('tabindex="0"'));
  assert.equal(stop.length, 1);
  assert.match(stop[0], /aria-pressed="true"/);
  // Drawn last, so that no frame has to move it.
  assert.equal(selected.at(-1), stop[0]);
  const few = draw('layout=bipartite&left=topic&right=typeId');
  assert.equal((few.match(/<path class="ml-network-edge-hit"[^>]*tabindex="0"/g) || []).length, 0);
});
test('the connections of a selected node are buttons, in every language', () => {
  for (const lang of ['lv', 'de', 'en']) {
    const markup = draw(
        'connection=' +
          encodeURIComponent(JSON.stringify({ kind: 'node', field: 'topic', value: '13' })),
        lang,
      ),
      list = markup.match(
        /<details class="ml-network-connections"><summary>(\d+) [^<]+<\/summary>(.*?)<\/details>/s,
      );
    assert.ok(list);
    assert.ok(Number(list[1]) > 1);
    assert.equal(
      (list[2].match(/<button type="button" data-network-connection="\d+">/g) || []).length,
      Number(list[1]),
    );
    const counts = [...list[2].matchAll(/<b>(\d+)<\/b>/g)].map((match) => Number(match[1]));
    assert.deepEqual(
      counts,
      [...counts].sort((a, b) => b - a),
    );
    assert.match(markup, /aria-describedby="ml-network-keys"/);
    assert.match(markup, /id="ml-network-keys">[^<]{40,}</);
  }
  assert.doesNotMatch(draw(), /ml-network-connections/);
});
test('focused nodes and connections keep a visible mark in the published styles', () => {
  const folder = new URL('../build/_astro/', import.meta.url),
    scripts = readdirSync(folder)
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(new URL(name, folder), 'utf8'))
      .concat(readFileSync(new URL('../build/dati/index.html', import.meta.url), 'utf8'))
      .join('\n');
  for (const part of [
    '.ml-network-nodes:has(.ml-network-node:focus-visible)+.ml-network-focus-ring{display:inline}',
    '.ml-network-edge-hit:focus-visible{stroke:',
  ])
    assert.ok(scripts.includes(part), part);
});
test('arrow keys do not close the filter menus of the persons page', () => {
  const source = compactCode(
      readFileSync(new URL('../src/persons/browser.ts', import.meta.url), 'utf8'),
    ),
    handler = source.slice(source.indexOf('key=choice.dataset.personFilterChoice'));
  assert.match(
    handler.slice(0, 700),
    /if\(browsing\)[^;]*:checked[^;]*focus\(\);elsecloseFilterMenu\(menu\);/,
  );
});
test('result cards keep a focus outline and the sort menu is never hidden', () => {
  const folder = new URL('../build/_astro/', import.meta.url),
    page = (name) => readFileSync(new URL(`../build/${name}/index.html`, import.meta.url), 'utf8'),
    css = readdirSync(folder)
      .filter((name) => /\.(css|js)$/.test(name))
      .map((name) => readFileSync(new URL(name, folder), 'utf8'))
      .concat(page('teksti'), page('dati'))
      .join('\n');
  assert.match(css, /\.result-card:focus-visible\{outline:2px solid var\(--blue\)!important/);
  assert.doesNotMatch(css, /\.browser-toolbar \.view-tools\{display:none\}/);
  assert.match(
    css,
    /data-overview-tabs a\[aria-current=page\]\{[^}]*--link-hover-color:var\(--paper\)/,
  );
  // The column headings that sort the table are hidden on phones, so the menu has to stay.
  assert.match(page('teksti'), /<div class="card-sort"[^>]*>/);
  assert.doesNotMatch(page('teksti'), /<div class="card-sort"[^>]* hidden/);
  assert.doesNotMatch(
    readFileSync(new URL('../src/pages/teksti/index.astro', import.meta.url), 'utf8'),
    /cardSortWrap/,
  );
});
