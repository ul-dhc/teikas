import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expectedStatsVersion } from '../src/lib/endpoints.js';

// Runs the real script of the statistics page. The DOM is stubbed and the receiver is answered here; nothing is sent.
const html = readFileSync(new URL('../build/stats/index.html', import.meta.url), 'utf8');
let run = 0;
const scriptEndpoint = 'https://script.google.com/macros/s/test-id/exec';
async function open({
  endpoint = scriptEndpoint,
  address = 'https://dhc.lu.lv/teikas/stats/',
} = {}) {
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
  // The buttons of the period menu keep what the script sets on them.
  const buttons = [7, 30, 90, 365].map((days) => {
    const on = {},
      attributes = {};
    return {
      dataset: { statsDays: String(days) },
      disabled: false,
      on,
      attributes,
      addEventListener: (type, fn) => (on[type] = fn),
      setAttribute: (name, value) => (attributes[name] = value),
    };
  });
  const root = {
    dataset: { endpoint },
    querySelector: find,
    querySelectorAll: (selector) => (selector === '[data-stats-days]' ? buttons : []),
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
    value: new URL(address),
  });
  await import(`../src/scripts/admin-stats.ts?${run++}`);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const answer = async (data) => {
    listeners.message({
      origin: 'https://script.google.com',
      data: {
        type: 'teikas-stats',
        requestId: sent.at(-1).requestId,
        ok: true,
        version: expectedStatsVersion,
        ...data,
      },
    });
    await settle();
  };
  return {
    find,
    sent,
    answer,
    buttons,
    // An answer to a request that is not the last one.
    async answerTo(index, data) {
      listeners.message({
        origin: 'https://script.google.com',
        data: {
          type: 'teikas-stats',
          requestId: sent[index].requestId,
          ok: true,
          version: expectedStatsVersion,
          ...data,
        },
      });
      await settle();
    },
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

const label = (page) => page.find('[data-stats-period-label]').textContent;
test('a failed change of the period leaves the old period, its label and its figures', async () => {
  const page = await open();
  await page.signIn();
  await page.answer({ reports, visits: { ...visits, days: 7 } });
  const seven = label(page);
  page.buttons[1].on.click();
  assert.equal(page.sent.at(-1).days, '30');
  assert.equal(label(page), seven, 'the label stays until the figures have come');
  await page.answer({ ok: false, code: 'unavailable' });
  assert.equal(label(page), seven);
  assert.equal(page.find('[data-stats-total]').textContent, '42');
  assert.equal(page.buttons[0].attributes['aria-pressed'], 'true');
  assert.equal(page.buttons[1].attributes['aria-pressed'], 'false');
  assert.match(page.find('[data-stats-status]').textContent, /Neizdevās ielādēt/);
  // The next read of the same period gives the new one.
  page.buttons[1].on.click();
  await page.answer({ reports, visits: { ...visits, days: 30, total: 99 } });
  assert.notEqual(label(page), seven);
  assert.equal(page.find('[data-stats-total]').textContent, '99');
  assert.deepEqual(
    page.buttons.map((button) => button.attributes['aria-pressed']),
    ['false', 'true', 'false', 'false'],
  );
  assert.equal(page.find('[data-stats-status]').textContent, '');
});
test('figures of another period than the one asked for are not shown under its label', async () => {
  const page = await open();
  await page.signIn();
  await page.answer({ reports, visits: { ...visits, days: 7 } });
  const seven = label(page);
  page.buttons[2].on.click();
  await page.answer({ reports, visits: { ...visits, days: 30, total: 5 } });
  assert.equal(label(page), seven);
  assert.equal(page.find('[data-stats-total]').textContent, '42');
  assert.match(page.find('[data-stats-status]').textContent, /Neizdevās ielādēt/);
});
test('the late answer of an earlier session does not release the busy state of the current one', async () => {
  const page = await open();
  await page.signIn();
  const old = page.sent.length - 1;
  assert.equal(page.sent[old].action, 'stats-read');
  page.find('[data-stats-logout]').on.click();
  assert.equal(page.find('[data-stats-refresh]').disabled, false);
  await page.signIn();
  const current = page.sent.length - 1;
  assert.equal(page.sent[current].action, 'stats-read');
  assert.equal(page.find('[data-stats-refresh]').disabled, true);
  await page.answerTo(old, { reports });
  assert.equal(page.find('[data-stats-refresh]').disabled, true, 'still the new session');
  assert.ok(page.buttons.every((button) => button.disabled));
  assert.equal(page.find('[data-stats-report-count]').textContent, '–', 'nothing of the old read');
  await page.answerTo(current, { reports, visits });
  assert.equal(page.find('[data-stats-refresh]').disabled, false);
  assert.equal(page.find('[data-stats-total]').textContent, '42');
});
test('the password goes only to an address of a Google Apps Script web app', async () => {
  for (const endpoint of [
    'http://localhost:8000/macros/s/x/exec',
    'https://example.org/macros/s/x/exec',
    'https://script.google.com/macros/s/x/dev',
    '',
  ]) {
    const page = await open({ endpoint });
    page.find('[name=password]').value = 'secret-password-1';
    await page.find('[data-stats-login]').on.submit({ preventDefault() {} });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(page.sent.length, 0, endpoint);
    assert.match(page.find('[data-stats-status]').textContent, /Neizdevās ielādēt/);
  }
  const page = await open();
  await page.signIn();
  assert.equal(page.sent[0].password, 'test');
});
test('from an address at which the gateway does not answer, the form is replaced by the address to use', async () => {
  for (const address of [
    'https://ul-dhc.github.io/teikas/stats/',
    'http://dhc.lu.lv/teikas/stats/',
    'https://evil.example/teikas/stats/',
  ]) {
    const page = await open({ address });
    assert.equal(page.find('[data-stats-login]').hidden, true, address);
    assert.equal(page.find('[data-stats-login] button').disabled, true);
    const status = page.find('[data-stats-status]');
    assert.match(status.textContent, /^Statistika darbojas tikai adresē/);
    assert.equal(status.children[1].href, 'https://dhc.lu.lv/teikas/stats/');
    assert.equal(page.sent.length, 0);
  }
  for (const address of [
    'https://dhc.lu.lv/teikas/stats/',
    'http://localhost:4321/teikas/stats/',
  ]) {
    const page = await open({ address });
    assert.equal(page.find('[data-stats-login]').hidden, false, address);
    assert.equal(page.find('[data-stats-login] button').disabled, false);
    assert.equal(page.find('[data-stats-status]').textContent, '');
  }
});
test('the screen classes of GoatCounter are named in the language of the page', async () => {
  const page = await open();
  await page.signIn();
  await page.answer({
    reports,
    visits: {
      ...visits,
      screens: ['phone', 'largephone', 'tablet', 'desktop', 'desktophd', 'unknown'].map((id) => ({
        id,
        name: 'English name of ' + id,
        count: 1,
      })),
    },
  });
  const table = page.find('[data-stats-screens]').innerHTML;
  assert.doesNotMatch(table, /English name/);
  assert.match(table, /Lielie telefoni un mazie planšetdatori/);
});
test('a code of a locked sign-in tells the owner to wait longer than a minute', async () => {
  const page = await open();
  page.find('[name=password]').value = 'x';
  void page.find('[data-stats-login]').on.submit({ preventDefault() {} });
  await page.answer({ ok: false, code: 'locked' });
  assert.match(page.find('[data-stats-status]').textContent, /vēlāk/);
});
test('a script that is older than the page is named in the status line', async () => {
  for (const version of [undefined, expectedStatsVersion - 1]) {
    const page = await open();
    await page.signIn();
    await page.answer({ reports, visits, version });
    assert.match(page.find('[data-stats-status]').textContent, /novecojis/, String(version));
    assert.equal(page.find('[data-stats-total]').textContent, '42');
  }
  const page = await open();
  await page.signIn();
  await page.answer({ reports, visits });
  assert.equal(page.find('[data-stats-status]').textContent, '');
});
