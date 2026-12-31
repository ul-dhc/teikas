import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { createUrlHistory } from '../src/lib/url-history.js';

function browser(href = 'https://example.org/teikas/dati/#network') {
  const entries = [href],
    listeners = {},
    calls = [];
  let index = 0,
    timers = new Map(),
    next = 1;
  const win = {
    get location() {
      return { href: entries[index] };
    },
    history: {
      pushState: (_, __, url) => {
        calls.push('push');
        entries.splice(index + 1, Infinity, new URL(url, entries[index]).href);
        index++;
      },
      replaceState: (_, __, url) => {
        calls.push('replace');
        entries[index] = new URL(url, entries[index]).href;
      },
    },
    setTimeout: (fn) => {
      timers.set(next, fn);
      return next++;
    },
    clearTimeout: (id) => timers.delete(id),
    addEventListener: (type, fn) => (listeners[type] = fn),
    dispatchEvent() {},
  };
  return {
    win,
    entries,
    calls,
    go: (step) => {
      index += step;
    },
    pause: () => {
      const due = [...timers.values()];
      timers = new Map();
      due.forEach((fn) => fn());
    },
    leave: () => listeners.pagehide(),
  };
}
test('a long gesture writes the address once and adds no entry', () => {
  const b = browser(),
    url = createUrlHistory(b.win);
  for (let i = 0; i < 300; i++) url.replace(`/teikas/dati/?panX=${i}#network`);
  assert.deepEqual(b.calls, []);
  b.pause();
  assert.deepEqual(b.calls, ['replace']);
  assert.deepEqual(b.entries, ['https://example.org/teikas/dati/?panX=299#network']);
});
test('a step adds one entry, an unchanged address adds none, and the camera before it is kept for Back', () => {
  const b = browser();
  let written = 0;
  const url = createUrlHistory(b.win, () => written++);
  url.replace('/teikas/dati/?zoom=2#network');
  url.push('/teikas/dati/?zoom=2&layout=bipartite#network');
  url.push('/teikas/dati/?zoom=2&layout=bipartite#network');
  b.pause();
  assert.deepEqual(
    b.entries.map((entry) => new URL(entry).search),
    ['?zoom=2', '?zoom=2&layout=bipartite'],
  );
  assert.equal(written, 2);
});
test('a pending update never overwrites an entry reached by Back or another script', () => {
  const b = browser(),
    url = createUrlHistory(b.win);
  url.push('/teikas/dati/?layout=bipartite#network');
  url.replace('/teikas/dati/?layout=bipartite&zoom=3#network');
  b.go(-1);
  b.pause();
  assert.equal(b.entries[0], 'https://example.org/teikas/dati/#network');
  url.replace('/teikas/dati/?zoom=4#network');
  url.cancel();
  b.pause();
  assert.equal(b.entries[0], 'https://example.org/teikas/dati/#network');
  url.replace('/teikas/dati/?zoom=5#network');
  b.leave();
  assert.match(b.entries[0], /zoom=5/);
});

// The network module is written for the bundler, so resolve its extensionless TypeScript imports here.
const stubNetwork =
  'data:text/javascript,export const createNetwork=options=>{globalThis.networkOptions=options;return new Proxy({attach(){},read(){},write(params){params.set("zoom",globalThis.zoom);},selectedRows:rows=>rows},{get:(target,key)=>target[key]??(()=>"")});}';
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
async function network() {
  const listeners = {},
    steps = [],
    element = new Proxy(function () {}, {
      get: (_, key) =>
        key === Symbol.toPrimitive ? () => '' : key === 'querySelectorAll' ? () => [] : element,
      set: () => true,
      apply: () => element,
    });
  const listen = (type, fn) => (listeners[type] ??= []).push(fn);
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.document = { addEventListener: listen };
  const { createNetwork } = await import('../src/network/network.ts');
  const view = createNetwork({
    lang: () => 'lv',
    types: [],
    topics: [],
    metadataLabels: {},
    change: (step) => steps.push(step),
    sync: () => steps.push('sync'),
  });
  const root = { addEventListener: listen, querySelector: () => element, isConnected: true };
  view.attach(root);
  const point = () => ({
      x: 0,
      y: 0,
      matrixTransform() {
        return { x: this.x, y: this.y };
      },
    }),
    svg = {
      createSVGPoint: point,
      getScreenCTM: () => ({ inverse: () => ({}) }),
      setPointerCapture() {},
      hasPointerCapture: () => false,
    };
  const canvas = {
    closest: (selector) => (selector === '.ml-network-svg' ? svg : null),
    matches: () => false,
  };
  const fire = (type, event) =>
    listeners[type].forEach((fn) => fn({ preventDefault() {}, target: canvas, ...event }));
  const action = (name) =>
    view.handleClick(root, {
      matches: () => false,
      closest: (selector) =>
        selector === '[data-network-action]' ? { dataset: { networkAction: name } } : null,
    });
  const setting = (name, value, type) =>
    view.handleSetting(root, { dataset: { networkSetting: name }, value, type });
  return { fire, action, setting, take: () => steps.splice(0) };
}
test('wheel, pan, pinch, zoom buttons and the brightness slider only update the current entry', async () => {
  const { fire, action, take } = await network(),
    touch = (x) => [
      { clientX: 0, clientY: 0 },
      { clientX: x, clientY: 0 },
    ];
  for (let i = 0; i < 5; i++) fire('wheel', { deltaY: -1 });
  fire('pointerdown', { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  for (let i = 1; i < 6; i++) fire('pointermove', { pointerId: 1, clientX: i * 20, clientY: 0 });
  fire('pointerup', { pointerId: 1 });
  fire('touchstart', { touches: touch(100) });
  fire('touchmove', { touches: touch(150) });
  fire('touchend', { touches: [] });
  action('zoomIn');
  fire('input', {
    target: { dataset: { networkSetting: 'threadBrightness' }, value: '1.5', closest: () => null },
  });
  assert.deepEqual(take(), Array(13).fill('sync'));
});
test('view changes are steps, sliders update the entry and interface toggles leave the history alone', async () => {
  const { fire, action, setting, take } = await network();
  action('labels');
  action('palette-troll');
  setting('layout', 'bipartite', 'select-one');
  assert.deepEqual(take(), ['push', 'push', 'push']);
  for (const name of ['nodeSize', 'textSize', 'intensity', 'threadBrightness'])
    setting(name, '1.2', 'range');
  assert.deepEqual(take(), Array(4).fill('replace'));
  for (const name of [
    'settings',
    'settings',
    'filters',
    'fullscreen',
    'fullscreen',
    'scatter',
    'scale-nodeSize',
  ])
    action(name);
  fire('click', {});
  assert.deepEqual(take(), Array(8).fill('none'));
});
const importPage = async (file, b) => {
  const payload = JSON.stringify({ types: [], topics: [], base: '/teikas/', metadataLabels: {} });
  const element = new Proxy(function () {}, {
    get: (_, key) =>
      key === 'textContent'
        ? payload
        : key === Symbol.toPrimitive
          ? () => ''
          : key === 'querySelectorAll'
            ? () => []
            : key === 'dataset'
              ? {}
              : element,
    set: () => true,
    apply: () => element,
  });
  Object.assign(globalThis, {
    zoom: '1',
    window: b.win,
    document: element,
    history: b.win.history,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: () => null, setItem() {} },
  });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    get: () => {
      const { href, pathname, search, hash } = new URL(b.win.location.href);
      return { href, pathname, search, hash };
    },
  });
  await import(file);
};
test('the network page connects camera updates to the current entry and real changes to new entries', async () => {
  const b = browser();
  await importPage('../src/network/main.ts', b);
  const { sync, change } = globalThis.networkOptions;
  for (let i = 2; i < 200; i++) {
    globalThis.zoom = String(i);
    sync();
  }
  b.pause();
  assert.equal(b.entries.length, 1);
  assert.match(b.entries[0], /zoom=199/);
  globalThis.zoom = '5';
  change('none');
  b.pause();
  assert.equal(b.entries.length, 1);
  assert.match(b.entries[0], /zoom=199/);
  change('replace');
  b.pause();
  assert.equal(b.entries.length, 1);
  assert.match(b.entries[0], /zoom=5/);
  globalThis.zoom = '6';
  change('push');
  change('push');
  assert.equal(b.entries.length, 2);
});
test('the network keeps a selection after the # while the view changes', async () => {
  const long = Array.from({ length: 700 }, (_, i) => String(130101001 + i * 2)).join(','),
    short = '130101001,130101003';
  for (const [index, [address, search, hash]] of [
    [`/teikas/dati/#network&selection=${encodeURIComponent(long)}`, null, long],
    [`/teikas/dati/?selection=${encodeURIComponent(long)}#network`, null, long],
    [`/teikas/dati/?selection=${encodeURIComponent(short)}#network`, short, null],
  ].entries()) {
    const b = browser('https://example.org' + address);
    await importPage(`../src/network/main.ts?${index}`, b);
    globalThis.zoom = '3';
    globalThis.networkOptions.change('push');
    const url = new URL(b.entries.at(-1));
    assert.equal(url.searchParams.get('zoom'), '3');
    assert.equal(url.searchParams.get('selection'), search);
    assert.equal(new URLSearchParams(url.hash.slice(1)).get('selection'), hash);
    assert.match(url.hash, /^#network(&|$)/);
  }
});
