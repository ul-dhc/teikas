import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

// Runs the real scripts of both data views on the built corpus. Only the drawing of the network and the DOM are stubbed.
const html = readFileSync(new URL('../build/dati/index.html', import.meta.url), 'utf8'),
  payload = (id) => html.match(new RegExp(`id="${id}"[^>]*>(.*?)</script>`, 's'))[1];
const stubNetwork =
  'data:text/javascript,export const createNetwork=()=>new Proxy({suppressClick:false,presentation:false,attach(){},read(){},write(){},render(rows,filters){globalThis.shown={count:rows.length,filters};return "";},handleClick:()=>false,selectedRows:rows=>rows},{get:(target,key)=>key in target?target[key]:()=>""});';
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './network' && context.parentURL.endsWith('/network/dashboard.ts')
      ? { url: stubNetwork, shortCircuit: true }
      : specifier.startsWith('.') &&
          context.parentURL &&
          existsSync(new URL(specifier + '.ts', context.parentURL))
        ? next(specifier + '.ts', context)
        : next(specifier, context),
});
let run = 0;
async function open(view, query, lang = 'lv', storage = { getItem: () => null, setItem() {} }) {
  const listeners = {},
    root = {};
  let href = new URL(`/teikas/dati/${query}#${view}`, 'https://example.org').href,
    tags = '';
  const nothing = new Proxy(function () {}, {
    get: (_, key) =>
      key === Symbol.toPrimitive ? () => '' : key === 'querySelectorAll' ? () => [] : nothing,
    set: () => true,
    apply: () => nothing,
  });
  Object.assign(root, {
    closest: () => root,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
    querySelector: (selector) =>
      selector === '.ml-network-workspace'
        ? { insertAdjacentHTML: (_, value) => (tags = value) }
        : selector.startsWith('.ml-network-stage') || selector.includes(':not([hidden])')
          ? null
          : nothing,
  });
  const document = {
    documentElement: { dataset: { uiLang: lang }, classList: { toggle() {} } },
    body: nothing,
    addEventListener() {},
    querySelector: () => nothing,
    querySelectorAll: () => [],
    getElementById: (id) =>
      id === 'ml-data' || id === 'overview-data'
        ? { textContent: payload(id) }
        : id === 'ml-dashboard-content'
          ? root
          : null,
  };
  const history = {
    pushState: (_, __, url) => (href = new URL(url, href).href),
    replaceState: (_, __, url) => (href = new URL(url, href).href),
  };
  const window = {
    get location() {
      return { href };
    },
    history,
    addEventListener() {},
    dispatchEvent() {},
    setTimeout: () => 0,
    clearTimeout() {},
  };
  Object.assign(globalThis, {
    window,
    document,
    history,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    CSS: { escape: (value) => value },
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      if (!storage) throw new DOMException('blocked', 'SecurityError');
      return storage;
    },
  });
  Object.defineProperty(globalThis, 'location', { configurable: true, get: () => new URL(href) });
  await import(`../src/${view === 'network' ? 'network/main' : 'ml-index/data-main'}.ts?${run++}`);
  const click = (button) =>
    listeners.click.forEach((fn) =>
      fn({
        target: {
          closest: (selector) =>
            selector.startsWith('button')
              ? {
                  dataset: {},
                  hasAttribute: (name) => name in (button.attributes ?? {}),
                  ...button,
                }
              : null,
        },
      }),
    );
  return {
    count: () =>
      view === 'network'
        ? globalThis.shown.count
        : Number(root.innerHTML.match(/data-selected-count>([^<]*)</)[1].replace(/\D/g, '')),
    tags: () =>
      [
        ...(view === 'network' ? tags : root.innerHTML).matchAll(
          /data-remove-filter="([^"]+)" aria-label="[^"]*">([^<]*)</g,
        ),
      ].map((match) => match.slice(1)),
    filters: () => globalThis.shown.filters,
    remove: (field) => click({ dataset: { removeFilter: field } }),
    reset: () => click({ attributes: { 'data-reset-stats': '' } }),
    url: () => new URL(href),
  };
}
for (const view of ['network', 'overview']) {
  test(`${view}: a section and a selection have tags in every language, and each can be removed`, async () => {
    for (const [lang, section, selection] of [
      ['lv', 'Apakšnodaļa: Dievs rada pasauli', 'Teiku atlase (4)'],
      ['de', 'Unterkapitel: Gott erschafft die Welt', 'Sagenauswahl (4)'],
      ['en', 'Subsection: Dievs rada pasauli', 'Selected legends (4)'],
    ]) {
      const page = await open(view, '?section=130101&selection=130101001~130101004', lang);
      assert.equal(page.count(), 4);
      assert.deepEqual(page.tags(), [
        ['section', section],
        ['selection', selection],
      ]);
      page.remove('selection');
      assert.equal(page.count(), 15);
      assert.equal(page.url().searchParams.has('selection'), false);
      assert.equal(page.url().searchParams.get('section'), '130101');
      page.remove('section');
      assert.equal(page.count(), 3586);
      assert.deepEqual(page.tags(), []);
      assert.equal(page.url().searchParams.has('section'), false);
    }
  });
  test(`${view}: a value that no longer exists gives no legends and a tag that names it`, async () => {
    for (const [query, tag] of [
      ['?collector=Gone%20Person', ['collector', 'Gone Person']],
      ['?narrator=narrator-9999', ['narrator', 'narrator-9999']],
      ['?county=place-9999', ['county', 'place-9999']],
      ['?type=99.99', ['type', '99.99']],
      ['?topic=99', ['topic', '99']],
    ]) {
      const page = await open(view, query);
      assert.equal(page.count(), 0, query);
      assert.deepEqual(page.tags(), [tag]);
      if (view === 'network')
        assert.ok(page.filters().includes(`value="${tag[1]}" selected`), query);
      page.remove(tag[0]);
      assert.equal(page.count(), 3586, query);
      assert.equal(page.url().search, '');
    }
    const known = await open(view, '?collector=collector-0001');
    assert.equal(known.count(), 3);
  });
  test(`${view}: opens when browser storage is blocked`, async () => {
    const page = await open(view, '?section=130101', 'lv', null);
    assert.equal(page.count(), 15);
  });
  test(`${view}: reset returns to the whole corpus, also from an empty selection`, async () => {
    for (const [query, count] of [
      ['?section=130101', 15],
      ['?selection=', 0],
      ['?section=130101&selection=130101001', 1],
    ]) {
      const page = await open(view, query);
      assert.equal(page.count(), count, query);
      page.reset();
      assert.equal(page.count(), 3586, query);
      assert.deepEqual(page.tags(), []);
      assert.equal(page.url().search, '');
    }
  });
}
test('overview: a person or place named in an older address is found by name, and every tag shows the name', async () => {
  for (const query of ['?collector=-ts', '?collector=collector-0001']) {
    const page = await open('overview', query);
    assert.equal(page.count(), 3, query);
    assert.deepEqual(page.tags(), [['collector', '-ts']], query);
    page.remove('collector');
    assert.equal(page.count(), 3586);
  }
  const place = await open('overview', '?county=Aumeisteri');
  assert.equal(place.count(), 163);
  assert.deepEqual(place.tags(), [['county', 'Aumeisteri']]);
});
