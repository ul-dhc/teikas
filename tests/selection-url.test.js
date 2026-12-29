import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decodeSelection,
  encodeSelection,
  fragmentView,
  placeSelection,
  readSelection,
  selectionHref,
  watchSelection,
} from '../src/lib/selection.js';
import { selectionLink as networkLink } from '../src/network/statistics.js';
import { selectionLink as overviewLink } from '../src/ml-index/statistics.js';
import { explorationHrefs, textsHref } from '../src/persons/model.js';
import { compactCode } from './compact.js';

const legends = JSON.parse(
  readFileSync(new URL('../teikas_json/legends.json', import.meta.url), 'utf8'),
);
const map = JSON.parse(readFileSync(new URL('../src/data/map-data.json', import.meta.url), 'utf8')),
  mapped = map.legends.features.map((feature) => feature.properties);
const at = (href) => new URL(href, 'https://dhc.lu.lv');
const same = (href, records) =>
  assert.deepEqual(
    decodeSelection(readSelection(at(href)), legends).sort(),
    records.map((record) => record.id).sort(),
  );
// What the browser sends to the server, with room for the parameters the map adds.
const requested = (href) => {
  const { pathname, search } = at(href);
  return (pathname + search).length;
};
const cohorts = {
  'whole corpus': legends,
  'no narrator': legends.filter((r) => !r.narratorId),
  'with narrator': legends.filter((r) => r.narratorId),
  'every other legend': legends.filter((_, index) => index % 2),
  'one volume': legends.filter((r) => r.volume === '13'),
  'one legend': legends.slice(0, 1),
  'map, all mapped': mapped,
  'map, no narrator': mapped.filter((r) => !r.narrator),
  'map, undated': mapped.filter((r) => !r.year),
  unmapped: map.unmappedLegends,
};
for (const [name, records] of Object.entries(cohorts))
  test(`links for "${name}" stay short for the server and keep the exact legends`, () => {
    const ids = records.map((record) => record.id),
      person = { id: 'narrator-1', role: 'narrator', name: 'X', ids, unknown: true };
    for (const href of [
      networkLink('/teikas/', records),
      overviewLink('/teikas/', records),
      textsHref('/teikas/', person),
      selectionHref('/teikas/teksti/?place=place-0001', ids),
      ...Object.values(explorationHrefs('/teikas/', person)),
    ]) {
      assert.ok(requested(href) < 5000, `${requested(href)}: ${href.slice(0, 80)}`);
      same(href, records);
    }
  });
// Numeric ids of the texts always fit in the query in the compact form (see lib/selection.js);
// ids of another kind are written one by one, and a long list of them has to go after the #.
const unusual = legends.map((record) => 'text-' + record.id);
test('short selections stay in the query and only long ones move after the #', () => {
  assert.equal(
    selectionHref('/teikas/teksti/', ['130101002', '130101001', '130101005']),
    `/teikas/teksti/?selection=${encodeSelection(['130101001', '130101002', '130101005'])}`,
  );
  assert.equal(
    selectionHref('/teikas/teksti/', ['text-1', 'text-2']),
    '/teikas/teksti/?selection=text-1%2Ctext-2',
  );
  assert.match(selectionHref('/teikas/teksti/', unusual), /^\/teikas\/teksti\/#selection=/);
});
test('other parameters stay in the query and the data page keeps its view first', () => {
  const ids = cohorts['no narrator'].map((r) => r.id);
  for (const list of [ids, unusual]) {
    const texts = at(selectionHref('/teikas/teksti/?place=place-0001', list));
    assert.equal(texts.searchParams.get('place'), 'place-0001');
    assert.equal(texts.searchParams.has('selection'), list === ids);
    assert.equal(readSelection(texts), encodeSelection(list));
  }
  for (const view of ['network', 'overview'])
    for (const list of [ids, ids.slice(0, 2), unusual]) {
      const url = at(selectionHref(`/teikas/dati/?layout=free#${view}`, list));
      assert.equal(fragmentView(url.hash), view);
      assert.equal(url.searchParams.get('layout'), 'free');
      assert.equal(readSelection(url), encodeSelection(list));
    }
});
test('old links with any selection in the query are still read, and missing differs from empty', () => {
  const raw = mapped.map((r) => r.id).join(',');
  assert.equal(readSelection(at('/teikas/teksti/?selection=' + encodeURIComponent(raw))), raw);
  assert.equal(readSelection(at('/teikas/teksti/')), null);
  assert.equal(readSelection(at('/teikas/teksti/#saturs')), null);
  assert.equal(readSelection(at('/teikas/teksti/?selection=')), '');
  assert.equal(readSelection(at(selectionHref('/teikas/teksti/', []))), '');
  assert.equal(placeSelection('/teikas/dati/#network', null), '/teikas/dati/#network');
});
function page(href) {
  const handlers = {},
    main = {
      focused: false,
      focus() {
        this.focused = true;
      },
    },
    win = {
      location: at(href),
      addEventListener: (type, fn) => (handlers[type] = fn),
      document: {
        querySelector: () => ({ addEventListener: (type, fn) => (handlers['skip-' + type] = fn) }),
        getElementById: () => main,
      },
    };
  return {
    win,
    main,
    go: (next) => {
      win.location = at(next);
      handlers.hashchange();
    },
    skip: () => {
      let prevented = false;
      handlers['skip-click']({
        preventDefault: () => {
          prevented = true;
        },
      });
      return prevented;
    },
  };
}
test('a page reloads only when the selection after the # changes', () => {
  const p = page('/teikas/teksti/#selection=1');
  let changes = 0;
  watchSelection(() => changes++, p.win);
  p.go('/teikas/teksti/?theme=x#selection=1');
  assert.equal(changes, 0);
  p.go('/teikas/teksti/#selection=2');
  assert.equal(changes, 1);
  p.go('/teikas/teksti/');
  assert.equal(changes, 2);
});
test('the skip link moves focus without dropping a selection after the #', () => {
  const p = page('/teikas/teksti/#selection=1');
  watchSelection(() => {}, p.win);
  assert.equal(p.skip(), true);
  assert.equal(p.main.focused, true);
  const plain = page('/teikas/teksti/?selection=1');
  watchSelection(() => {}, plain.win);
  assert.equal(plain.skip(), false);
  assert.equal(plain.main.focused, false);
});
test('every page that accepts a selection reads both places and watches for changes', () => {
  for (const file of [
    'src/map/main.ts',
    'src/pages/teksti/index.astro',
    'src/network/main.ts',
    'src/ml-index/data-main.ts',
    'src/scripts/data-page.ts',
  ]) {
    const source = compactCode(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
    assert.match(source, /readSelection\(location\)/, file);
    assert.doesNotMatch(
      source,
      /newURLSearchParams\(location\.search\)\.get\('selection'\)|params\.has\('selection'\)/,
      file,
    );
  }
  for (const file of ['src/map/main.ts', 'src/pages/teksti/index.astro'])
    assert.match(
      compactCode(readFileSync(new URL('../' + file, import.meta.url), 'utf8')),
      /watchSelection\(\(\)=>location\.reload\(\)\)/,
      file,
    );
});
