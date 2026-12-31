import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
const source = readFileSync('scripts/feedback/Stats.gs', 'utf8');
// The date functions of Apps Script work in the zone they are given. These do the same, so that a
// test can tell Europe/Riga from UTC.
function zoneParts(instant, zone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}
const formatDate = (date, zone, pattern) => {
  const { year, month, day } = zoneParts(date, zone);
  return pattern.replace('yyyy', year).replace('MM', month).replace('dd', day);
};
// Midnight of a day ('yyyy-MM-dd') in the zone, as the instant it is.
function parseDate(text, zone) {
  const local = Date.parse(text + 'T00:00:00Z');
  const offsetAt = (instant) => {
    const p = zoneParts(new Date(instant), zone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant;
  };
  const guess = local - offsetAt(local);
  return new Date(local - offsetAt(guess));
}
// The script's own Date, with a clock that stands still when the test says so and moves when the test
// says so (the second value is the number of milliseconds that have passed).
const clockAt = (now, passed) =>
  now
    ? class extends Date {
        constructor(...args) {
          super(...(args.length ? args : [Date.parse(now) + passed.ms]));
        }
        static now() {
          return Date.parse(now) + passed.ms;
        }
      }
    : Date;
function gateway(now) {
  const passed = { ms: 0 };
  const cache = new Map(),
    lifetimes = new Map(),
    props = new Map([
      ['TEIKAS_STATS_PASSWORD', 'test-only-password'],
      ['GOATCOUNTER_API_TOKEN', 'test-key'],
    ]);
  let reads = 0,
    fetches = 0;
  const locks = { script: 0, user: 0 };
  const context = vm.createContext({
    Date: clockAt(now, passed),
    console,
    FEEDBACK_SHEET_ID: 'test',
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => cache.get(k),
        put: (k, v, seconds) => {
          if (v.length > 100000) throw Error('too large');
          cache.set(k, v);
          lifetimes.set(k, seconds);
        },
        remove: (k) => cache.delete(k),
        removeAll: (keys) => keys.forEach((k) => cache.delete(k)),
      }),
    },
    // The sign-in has a lock of its own; the script lock belongs to the feedback writes.
    LockService: {
      getScriptLock: () => {
        locks.script++;
        return { waitLock() {}, releaseLock() {} };
      },
      getUserLock: () => {
        locks.user++;
        return { waitLock() {}, releaseLock() {} };
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 },
      Charset: { UTF_8: 1 },
      computeDigest: (_, v) => [...createHash('sha256').update(v).digest()],
      getUuid: randomUUID,
      sleep() {},
      formatDate,
      parseDate,
    },
    SpreadsheetApp: {
      openById: () => {
        reads++;
        return {
          getSheetByName: () => ({
            getLastRow: () => 2,
            getRange: () => ({
              getValues: () => [
                [
                  new Date(),
                  'error',
                  '</script><script>alert(1)</script>',
                  'https://dhc.lu.lv/teikas/',
                  'Jauns',
                ],
              ],
            }),
          }),
        };
      },
    },
    UrlFetchApp: {
      fetch: () => {
        fetches++;
        throw Error('offline');
      },
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 1 },
      createHtmlOutput: (s) => ({
        html: s,
        setXFrameOptionsMode() {
          return this;
        },
      }),
    },
  });
  vm.runInContext(source, context);
  function post(values) {
    const output = context.statsPost({
      clientUrl: 'https://dhc.lu.lv/teikas/stats/',
      requestId: randomUUID(),
      ...values,
    });
    let data;
    vm.runInNewContext(output.html.match(/<script>([\s\S]*)<\/script>/)[1], {
      window: {
        top: {
          postMessage: (d) => {
            data = d;
          },
        },
      },
    });
    return { data, html: output.html };
  }
  return {
    context,
    post,
    props,
    cache,
    lifetimes,
    locks,
    advance: (ms) => (passed.ms += ms),
    counters: () => ({ reads, fetches }),
  };
}
test('stats authentication prevents private reads and rejects invalid origins', () => {
  const g = gateway();
  assert.equal(g.post({ action: 'stats-read', token: 'x' }).data.code, 'unauthorized');
  assert.equal(g.post({ action: 'stats-login', password: 'wrong' }).data.code, 'unauthorized');
  assert.equal(
    g.post({
      action: 'stats-login',
      password: 'test-only-password',
      clientUrl: 'https://evil.example/teikas/stats/',
    }).data.code,
    'invalid',
  );
  assert.deepEqual(g.counters(), { reads: 0, fetches: 0 });
});
test('authenticated reports survive a visit API failure; HTML cannot execute report text', () => {
  const g = gateway(),
    token = g.post({ action: 'stats-login', password: 'test-only-password' }).data.token;
  const result = g.post({ action: 'stats-read', token, days: 7 });
  assert.equal(result.data.ok, true);
  assert.ok(Number.isFinite(Date.parse(result.data.asOf)));
  assert.equal(result.data.visits, null);
  assert.equal(result.data.visitsError, 'unavailable');
  assert.equal(result.data.reports.items[0].description, '</script><script>alert(1)</script>');
  assert.equal((result.html.match(/<script>/g) || []).length, 1);
  g.post({ action: 'stats-logout', token });
  assert.equal(g.post({ action: 'stats-read', token, days: 7 }).data.code, 'unauthorized');
});
test('password changes revoke sessions and missing setup fails closed', () => {
  const g = gateway(),
    token = g.post({ action: 'stats-login', password: 'test-only-password' }).data.token;
  g.props.set('TEIKAS_STATS_PASSWORD', 'a-changed-long-password');
  assert.equal(g.post({ action: 'stats-read', token, days: 7 }).data.code, 'unauthorized');
  g.props.delete('TEIKAS_STATS_PASSWORD');
  assert.equal(g.post({ action: 'stats-read', token, days: 7 }).data.code, 'setup');
  assert.deepEqual(g.counters(), { reads: 0, fetches: 0 });
});
test('GoatCounter boundaries exclude other DHC pages, events and stats', () => {
  const { context: c } = gateway();
  for (const p of ['/', '/other/', '/teikas-other/', '/teikas/stats/', '/teikas/stats'])
    assert.equal(c.statsIsTeikas(p, false), false);
  assert.equal(c.statsIsTeikas('/teikas/personas/', true), false);
  assert.equal(c.statsIsTeikas('/teikas/personas/?q=x', false), true);
  let call = 0;
  c.statsApi = () =>
    ++call === 1
      ? {
          more: true,
          paths: [
            { id: 1, path: '/' },
            { id: 2, path: '/teikas/' },
          ],
        }
      : {
          more: false,
          paths: [
            { id: 3, path: '/teikas/stats/' },
            { id: 4, path: '/teikas/personas/' },
          ],
        };
  assert.deepEqual(Array.from(c.statsPathIds()), [2, 4]);
  assert.equal(call, 2);
});
test('section totals include pages beyond the top 50, and DHC rows never leak', () => {
  const { context: c } = gateway();
  c.statsPathIds = () => [1];
  c.statsApi = () => ({
    hits: [
      { path: '/', count: 999 },
      ...Array.from({ length: 60 }, (_, i) => ({
        path: '/teikas/teksti/' + i + '/',
        count: 1,
        stats: [],
      })),
    ],
  });
  const result = c.statsVisits(7);
  assert.equal(result.total, 60);
  assert.equal(result.pages.length, 50);
  assert.equal(result.sections[0].count, 60);
  assert.equal(result.daily.length, 7);
});
test('a site with no TEIKAS paths returns genuine zero without a broad stats query', () => {
  const { context: c } = gateway();
  c.statsPathIds = () => [];
  c.statsApi = () => {
    throw Error('must not query all DHC');
  };
  const result = c.statsVisits(7);
  assert.equal(result.total, 0);
  assert.equal(result.pageCount, 0);
});

test('the password year follows the Riga calendar year without changing its prefix', () => {
  // 31 December 22:30 in UTC is already 1 January in Riga (UTC+2): the new year's password counts.
  const g = gateway('2026-12-31T22:30:00Z');
  g.props.set('TEIKAS_STATS_PASSWORD', 'test-prefix-2000');
  assert.equal(g.post({ action: 'stats-login', password: 'test-prefix-2027' }).data.ok, true);
  assert.equal(
    g.post({ action: 'stats-login', password: 'test-prefix-2026' }).data.code,
    'unauthorized',
  );
  // An hour earlier, it is still the old year in Riga.
  const before = gateway('2026-12-31T21:30:00Z');
  before.props.set('TEIKAS_STATS_PASSWORD', 'test-prefix-2000');
  assert.equal(before.post({ action: 'stats-login', password: 'test-prefix-2026' }).data.ok, true);
});

test('the days of the visit statistics are Riga days: they start and end at Riga midnight', () => {
  // 21:30 UTC on 15 June is 00:30 on 16 June in Riga (UTC+3 in summer).
  const { context: c } = gateway('2026-06-15T21:30:00Z');
  let range;
  c.statsPathIds = () => [1];
  c.statsApi = (_, params) => {
    range = params;
    return { hits: [{ path: '/teikas/', count: 1, stats: [] }] };
  };
  const result = c.statsVisits(7);
  assert.equal(range.start, '2026-06-09T21:00:00.000Z');
  assert.equal(range.end, '2026-06-16T21:00:00.000Z');
  assert.equal(result.daily.at(-1).day, '2026-06-16');
  assert.equal(result.daily.length, 7);
});

test('all-time visits start when counting began, not decades earlier, and fill missing days', () => {
  const g = gateway(),
    c = g.context;
  let requestedStart;
  c.statsPathIds = () => [1];
  c.statsApi = (_, params) => {
    requestedStart = params.start;
    return {
      hits: [
        {
          path: '/teikas/',
          count: 8,
          stats: [
            { day: '2026-08-02', daily: 0 },
            { day: '2026-08-03', daily: 3 },
            { day: '2026-08-05', daily: 5 },
          ],
        },
      ],
    };
  };
  const result = c.statsVisits(0);
  // Counting began on 1 August, Riga midnight (UTC+3).
  assert.equal(requestedStart, '2026-07-31T21:00:00.000Z');
  assert.equal(result.total, 8);
  assert.equal(result.daily[0].day, '2026-08-03');
  assert.equal(result.daily[1].count, 0);
  assert.equal(result.daily[2].count, 5);
  assert.ok(result.daily.length >= 3);
  const token = g.post({ action: 'stats-login', password: 'test-only-password' }).data.token;
  assert.equal(g.post({ action: 'stats-read', token, days: 0 }).data.ok, true);
});

test('GoatCounter failures log the HTTP status without exposing the API token', () => {
  const { context: c } = gateway(),
    logs = [];
  c.console = { warn: (message) => logs.push(message) };
  c.UrlFetchApp.fetch = () => ({
    getResponseCode: () => 403,
    getContentText: () => JSON.stringify({ error: 'Rejected test-key' }),
  });
  assert.throws(() => c.statsApi('paths', { Limit: 1 }), /unavailable/);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /HTTP 403/);
  assert.ok(!logs[0].includes('test-key'));
  assert.match(logs[0], /redacted/);
});

test('country breakdown applies the complete TEIKAS path scope to every page', () => {
  const { context: c } = gateway(),
    requests = [];
  c.statsApi = (path, params) => {
    requests.push({ path, ...params });
    return params.include_paths === '-1'
      ? { stats: [] }
      : {
          stats: [{ id: params.offset ? 'EE' : 'LV', name: 'Country', count: 2 }],
          more: !params.offset,
        };
  };
  const items = c.statsDimension('locations', [2, 4], '2026-01-01', '2026-11-06');
  assert.deepEqual(
    Array.from(items, (item) => item.id),
    ['LV', 'EE'],
  );
  assert.ok(requests.every((request) => request.path === 'stats/locations'));
  assert.deepEqual(
    requests.map((request) => request.include_paths),
    ['-1', '2,4', '2,4'],
  );
  assert.deepEqual(
    requests.map((request) => request.offset),
    [0, 0, 1],
  );
});
test('breakdowns fail closed when the service ignores path filters', () => {
  const { context: c } = gateway();
  let calls = 0;
  c.statsApi = () => {
    calls++;
    return { stats: [{ id: 'LV', count: 99 }] };
  };
  assert.throws(
    () => c.statsDimension('locations', [2, 4], '2026-01-01', '2026-11-06'),
    /unavailable/,
  );
  assert.equal(calls, 1);
  assert.deepEqual(Array.from(c.statsDimension('sizes', [], '', '')), []);
  assert.equal(calls, 1);
});

test('path pagination sends lowercase limit and after parameters expected by GoatCounter', () => {
  const { context: c } = gateway(),
    params = [];
  c.statsApi = (_, query) => {
    params.push({ ...query });
    return query.after === 0
      ? { more: true, paths: [{ id: 2, path: '/teikas/' }] }
      : { more: false, paths: [{ id: 5, path: '/teikas/personas/' }] };
  };
  assert.deepEqual(Array.from(c.statsPathIds()), [2, 5]);
  assert.deepEqual(params, [
    { limit: 200, after: 0 },
    { limit: 200, after: 2 },
  ]);
});
test('temporary rate limits and server errors are retried without returning false zeroes', () => {
  const { context: c } = gateway(),
    delays = [];
  let calls = 0;
  c.Utilities.sleep = (delay) => delays.push(delay);
  c.UrlFetchApp.fetch = () => {
    const status = [429, 503, 200][calls++];
    return {
      getResponseCode: () => status,
      getContentText: () =>
        JSON.stringify(status === 200 ? { paths: [{ id: 1 }] } : { error: 'Temporary failure' }),
    };
  };
  assert.equal(c.statsApi('paths', { limit: 1 }).paths[0].id, 1);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 2000]);
});

// Answers like GoatCounter: one visit from Latvia for every requested page, and no address above its limit.
const perPage = (urls) => ({
  fetch: (url) => {
    urls.push(url);
    assert.ok(url.length <= 2000, `${url.length} characters`);
    const params = new URL(url).searchParams,
      ids = (params.get('include_paths') || '').split(',').filter((id) => id && id !== '-1');
    const body = url.includes('/stats/hits')
      ? { hits: ids.map((id) => ({ path: `/teikas/teksti/${id}/`, count: 1, stats: [] })) }
      : { stats: ids.length ? [{ id: 'LV', name: 'Latvia', count: ids.length }] : [] };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(body) };
  },
});
test('breakdowns count every page of the whole corpus', () => {
  for (const [size, first] of [
    [1, 1],
    [120, 1],
    [121, 1],
    [3586, 1],
    [3586, 2000000000],
  ]) {
    const g = gateway(),
      urls = [];
    g.context.UrlFetchApp = perPage(urls);
    const ids = Array.from({ length: size }, (_, i) => first + i);
    g.context.statsPathIds = () => ids;
    const result = g.context.statsVisits(30);
    assert.equal(result.total, size);
    assert.equal(result.countries.length, 1);
    assert.equal(result.countries[0].count, size);
    assert.equal(result.screens[0].count, size);
    assert.ok(urls.length <= size / 35 + 6, `${urls.length} requests for ${size} pages`);
    const lifetime = g.lifetimes.get('stats-visits:v6:30');
    assert.equal(lifetime, Math.max(120, size));
    // A whole hour of reads that never come from the cache stays below 500 requests for one period.
    if (size === 3586) assert.ok((urls.length * 3600) / lifetime < 500);
  }
});
test('a breakdown with a missing batch is unavailable, not smaller, and is retried soon', () => {
  const g = gateway(),
    service = perPage([]);
  let requests = 0;
  g.context.UrlFetchApp = {
    fetch: (url) =>
      url.includes('/locations') && ++requests === 3
        ? { getResponseCode: () => 400, getContentText: () => '{}' }
        : service.fetch(url),
  };
  g.context.console = { warn() {} };
  g.context.statsPathIds = () => Array.from({ length: 500 }, (_, i) => i + 1);
  const result = g.context.statsVisits(7);
  assert.equal(result.countries, null);
  assert.equal(result.screens[0].count, 500);
  assert.equal(g.lifetimes.get('stats-visits:v6:7'), 120);
});
test('a later read lists only pages added since the last one', () => {
  const g = gateway(),
    c = g.context,
    after = [];
  let pages = [
    { id: 2, path: '/teikas/' },
    { id: 3, path: '/other/' },
  ];
  c.statsApi = (_, params) => {
    after.push(params.after);
    return { more: false, paths: pages.filter((page) => page.id > params.after) };
  };
  assert.deepEqual(Array.from(c.statsPathIds()), [2]);
  pages.push({ id: 7, path: '/teikas/karte/' });
  assert.deepEqual(Array.from(c.statsPathIds()), [2, 7]);
  assert.deepEqual(Array.from(c.statsPathIds()), [2, 7]);
  assert.deepEqual(after, [0, 3, 7]);
});
test('reports are answered without asking GoatCounter, and older pages still get both', () => {
  const g = gateway(),
    token = g.post({ action: 'stats-login', password: 'test-only-password' }).data.token,
    read = (part) => g.post({ action: 'stats-read', token, days: 7, ...(part && { part }) }).data;
  const reports = read('reports');
  assert.equal(reports.reports.total, 1);
  assert.equal('visits' in reports, false);
  assert.equal(g.counters().fetches, 0);
  const visits = read('visits');
  assert.equal('reports' in visits, false);
  assert.equal(visits.visits, null);
  assert.equal(g.counters().reads, 1);
  const both = read();
  assert.equal(both.reports.total, 1);
  assert.equal(both.visits, null);
});

const login = (g, password) => g.post({ action: 'stats-login', password }).data;
const right = 'test-only-password';
test('only wrong passwords use up the limit, and a right one gives its place back', () => {
  const g = gateway('2026-06-15T12:00:00Z');
  for (let round = 0; round < 12; round++) assert.equal(login(g, right).ok, true);
  for (let wrong = 1; wrong <= 5; wrong++) assert.equal(login(g, 'wrong').code, 'unauthorized');
  // The sixth attempt of the minute is refused before the password is looked at, even the right one.
  assert.equal(login(g, right).code, 'busy');
  assert.equal(login(g, 'wrong').code, 'busy');
  g.advance(61000);
  assert.equal(login(g, right).ok, true);
});
test('wrong passwords are also limited per hour and per six hours', () => {
  const g = gateway('2026-06-15T12:00:00Z');
  // Four a minute stay under the limit of a minute.
  const wrongPasswords = (count) => {
    for (let i = 0; i < count; i++) {
      assert.equal(login(g, 'wrong').code, 'unauthorized');
      if (i % 4 === 3) g.advance(61000);
    }
  };
  wrongPasswords(20); // 12:00 to 12:05: the limit of the hour (20) is reached
  assert.equal(login(g, right).code, 'locked');
  g.advance(3600 * 1000); // a new hour
  assert.equal(login(g, right).ok, true);
  wrongPasswords(20); // 13:05: another 20, so the six hours have 40
  g.advance(3600 * 1000); // a new hour, but the same six hours
  assert.equal(login(g, right).code, 'locked');
  g.advance(4 * 3600 * 1000); // the next six hours
  assert.equal(login(g, right).ok, true);
});
test('the sign-in counters use the user lock, so that feedback writes cannot make the owner wait', () => {
  const g = gateway('2026-06-15T12:00:00Z');
  login(g, 'wrong');
  login(g, right);
  assert.equal(g.locks.script, 0);
  assert.ok(g.locks.user >= 3);
});
test('the owner can clear the limits when wrong passwords have used them up', () => {
  const g = gateway('2026-06-15T12:00:00Z');
  for (let i = 0; i < 5; i++) login(g, 'wrong');
  assert.equal(login(g, right).code, 'busy');
  g.context.resetTeikasStatsLimits();
  assert.equal(login(g, right).ok, true);
});
test('a password that is too short is refused before an attempt is counted', () => {
  const g = gateway('2026-06-15T12:00:00Z');
  g.props.set('TEIKAS_STATS_PASSWORD', 'short-2000');
  assert.equal(login(g, 'short-2026').code, 'setup');
  g.props.set('TEIKAS_STATS_PASSWORD', 'exactly-16-chars');
  assert.equal(login(g, 'exactly-16-chars').ok, true);
  g.props.set('TEIKAS_STATS_PASSWORD', 'fifteen-chars-1');
  assert.equal(login(g, 'fifteen-chars-1').code, 'setup');
  assert.equal(
    [...g.cache.keys()].filter((key) => key.startsWith('stats-attempts:')).length,
    3,
    'only the attempt with the right length took a place',
  );
});
test('request ids must have the shape of a UUID', () => {
  const g = gateway();
  for (const requestId of ['1'.repeat(36), 'a'.repeat(36), 'not-a-uuid', ''])
    assert.equal(
      g.post({ action: 'stats-login', password: right, requestId }).data.code,
      'invalid',
    );
});
test('a path segment that is a property of every object counts under other pages', () => {
  const { context: c } = gateway();
  for (const segment of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'])
    assert.equal(c.statsSection(`/teikas/${segment}/`), 'other', segment);
  assert.equal(c.statsSection('/teikas/teksti/12/'), 'texts');
  assert.equal(c.statsSection('/teikas/'), 'home');
  assert.equal(c.statsSection('/teikas'), 'home');
  assert.equal(c.statsSection('/teikas/par-projektu/'), 'about');
  c.statsPathIds = () => [1];
  c.statsApi = () => ({
    hits: [
      { path: '/teikas/constructor/', count: 3, stats: [] },
      { path: '/teikas/karte/', count: 2, stats: [] },
    ],
  });
  assert.deepEqual(
    Array.from(c.statsVisits(7).sections, ({ key, count }) => [key, count]),
    [
      ['other', 3],
      ['map', 2],
    ],
  );
});
