import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs the real script of the statistics page. The DOM is stubbed and the receiver is answered here; nothing is sent.
const html = readFileSync(new URL('../build/stats/index.html', import.meta.url), 'utf8');
let run = 0;
async function open() {
  const elements = new Map(),
    sent = [],
    listeners = {};
  const element = () => {
    const on = {};
    return {
      dataset: {},
      textContent: '',
      innerHTML: '',
      value: '',
      hidden: false,
      disabled: false,
      on,
      addEventListener: (type, fn) => (on[type] = fn),
      setAttribute() {},
      replaceChildren() {
        this.innerHTML = '';
      },
      focus() {},
      append(...children) {
        (this.children ??= []).push(...children);
      },
      remove() {},
    };
  };
  const find = (selector) => {
    if (!elements.has(selector)) elements.set(selector, element());
    return elements.get(selector);
  };
  const root = {
    dataset: { endpoint: 'https://script.google.com/test' },
    querySelector: find,
    querySelectorAll: () => [],
  };
  find('[data-stats-login] button').disabled = true;
  const document = {
    documentElement: { dataset: { uiLang: 'lv' } },
    body: element(),
    querySelector: (selector) =>
      selector === '#ui-translations'
        ? { textContent: html.match(/id="ui-translations"[^>]*>(.*?)<\/script>/s)[1] }
        : root,
    createElement: () =>
      Object.assign(element(), {
        submit() {
          sent.push(Object.fromEntries(this.children.map((input) => [input.name, input.value])));
        },
      }),
  };
  Object.assign(globalThis, {
    document,
    window: {
      setTimeout: (_, delay) => {
        sent.delay = delay;
        return 0;
      },
      clearTimeout() {},
      dispatchEvent() {},
      addEventListener: (type, fn) => (listeners[type] = fn),
    },
  });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: new URL('https://dhc.lu.lv/teikas/stats/'),
  });
  await import(`../src/scripts/admin-stats.ts?${run++}`);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const answer = async (data) => {
    listeners.message({
      origin: 'https://script.google.com',
      data: { type: 'teikas-stats', requestId: sent.at(-1).requestId, ok: true, ...data },
    });
    await settle();
  };
  return {
    find,
    sent,
    answer,
    async signIn() {
      find('[name=password]').value = 'test';
      void find('[data-stats-login]').on.submit({ preventDefault() {} });
      await answer({ token: 'token' });
    },
  };
}
const reports = {
  total: 1,
  truncated: false,
  items: [
    {
      date: '2026-12-01T10:00:00Z',
      kind: 'Kļūda',
      description: 'Teksts <b>',
      page: 'https://dhc.lu.lv/teikas/',
      status: 'Jauns',
    },
  ],
};
const visits = {
  sections: [],
  pages: [],
  daily: [{ day: '2026-12-01', count: 42 }],
  total: 42,
  pageCount: 3,
  screens: [{ id: 'phone', name: '', count: 42 }],
  countries: null,
};
test('the sign-in form cannot put the password in the address before its script runs', async () => {
  const form = html.match(/<form class="stats-login"[^>]*>.*?<\/form>/s)[0];
  assert.match(form, /^<form[^>]* method="post"/);
  assert.match(form, /<button[^>]* disabled[ >]/);
  const page = await open();
  assert.equal(page.find('[data-stats-login] button').disabled, false);
});
test('reports appear before the visits have arrived', async () => {
  const page = await open();
  await page.signIn();
  assert.equal(page.sent.at(-1).part, 'reports');
  await page.answer({ reports });
  assert.match(page.find('[data-stats-reports]').innerHTML, /Teksts &lt;b&gt;/);
  assert.equal(page.find('[data-stats-report-count]').textContent, '1');
  assert.equal(page.find('[data-stats-total]').textContent, '–');
  assert.equal(page.find('[data-stats-visits-status]').textContent, '');
  assert.equal(page.find('[data-stats-countries]').innerHTML, '');
  assert.equal(page.sent.at(-1).part, 'visits');
  assert.ok(page.sent.delay > 300000);
  await page.answer({ visits });
  assert.equal(page.find('[data-stats-total]').textContent, '42');
  assert.match(page.find('[data-stats-countries]').innerHTML, /nav pieejams/);
  assert.equal(page.find('[data-stats-report-count]').textContent, '1');
  assert.equal(page.find('[data-stats-status]').textContent, '');
});
test('reports stay when the visits fail', async () => {
  const page = await open();
  await page.signIn();
  await page.answer({ reports });
  await page.answer({ ok: false, code: 'unavailable' });
  assert.match(page.find('[data-stats-reports]').innerHTML, /Teksts/);
  assert.match(page.find('[data-stats-visits-status]').textContent, /nav pieejami/);
  assert.equal(page.find('[data-stats-refresh]').disabled, false);
});
test('a receiver that has not been updated yet is asked only once', async () => {
  const page = await open();
  await page.signIn();
  await page.answer({ reports, visits });
  assert.equal(page.find('[data-stats-total]').textContent, '42');
  assert.deepEqual(
    page.sent.map((values) => values.action),
    ['stats-login', 'stats-read'],
  );
});
