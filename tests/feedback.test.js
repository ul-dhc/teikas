import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reportAddress } from '../src/lib/report-address.js';
const code = readFileSync('scripts/feedback/Code.gs', 'utf8');
// What the sheet shows of a cell: a leading apostrophe makes the sheet keep the rest as text and is not shown.
const shown = (cell) => (typeof cell === 'string' ? cell.replace(/^'/, '') : cell);
function receiver() {
  const rows = [],
    cache = new Map(),
    used = { sheet: 0, locks: 0 };
  let locked = false;
  const sheet = {
    getRange: () => ({
      createTextFinder: (id) => ({
        matchEntireCell: () => ({ findNext: () => rows.some((row) => shown(row[5]) === id) }),
      }),
    }),
    appendRow: (row) => rows.push(row),
  };
  const context = vm.createContext({
    SpreadsheetApp: {
      openById: () => {
        used.sheet++;
        return { getSheetByName: () => sheet };
      },
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          used.locks++;
          locked = true;
        },
        releaseLock: () => (locked = false),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (key) => cache.get(key),
        put: (key, value) => cache.set(key, value),
      }),
    },
    HtmlService: {
      createHtmlOutput: (html) => ({
        html,
        setXFrameOptionsMode() {
          return this;
        },
      }),
      XFrameOptionsMode: { ALLOWALL: 1 },
    },
    ContentService: { createTextOutput: (text) => text },
  });
  vm.runInContext(code, context);
  const send = (p) =>
    JSON.parse(context.doPost({ parameter: p }).html.match(/postMessage\((.+),"https?:/)[1]);
  return { rows, send, context, used, cache, locked: () => locked };
}
const submission = {
  kind: 'error',
  description: 'Pārbaudes ziņojums',
  pageUrl: 'https://dhc.lu.lv/teikas/dati/?collector=collector-0625#network',
  requestId: '12345678-1234-1234-1234-123456789abc',
};
test('feedback preserves page state, writes no email and acknowledges only after writing', () => {
  const r = receiver();
  assert.equal(r.send(submission).ok, true);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].length, 6);
  assert.equal(shown(r.rows[0][3]), submission.pageUrl);
  assert.equal(r.rows[0][4], 'Jauns');
  assert.equal(r.locked(), false);
  assert.equal(r.send(submission).ok, true);
  assert.equal(r.rows.length, 1);
});
test('feedback rejects invalid data and stores formula-like text literally', () => {
  for (const changes of [
    { website: 'spam' },
    { description: 'a' },
    { description: 'a'.repeat(5001) },
    { kind: 'invalid' },
    { pageUrl: 'https://example.org/teikas/' },
    { pageUrl: 'https://dhc.lu.lv/other/' },
    { requestId: 'bad' },
    { requestId: '1'.repeat(36) },
    { requestId: 'a'.repeat(36) },
  ]) {
    const r = receiver();
    assert.equal(r.send({ ...submission, ...changes }).ok, false);
    assert.equal(r.rows.length, 0);
  }
  const r = receiver();
  assert.equal(
    r.send({ ...submission, description: '=IMPORTXML("https://example.org")' }).ok,
    true,
  );
  assert.ok(r.rows[0][2].startsWith("'="));
  assert.equal(r.context.doGet(), 'TEIKAS feedback receiver');
});
test('feedback caps anonymous write volume and releases the write lock on failure', () => {
  const r = receiver();
  for (let i = 0; i < 31; i++)
    assert.equal(
      r.send({ ...submission, requestId: `12345678-1234-1234-1234-${String(i).padStart(12, '0')}` })
        .ok,
      i < 30,
    );
  assert.equal(r.rows.length, 30);
  assert.equal(r.locked(), false);
});
test('a report from a page with a very long address is accepted', () => {
  const names = Array.from({ length: 823 }, (_, i) => `Vārds Uzvārds ${i}`).join('|'),
    map = new URL('https://dhc.lu.lv/teikas/karte/?volume=13&zoom=7');
  map.searchParams.set('collector', names);
  map.searchParams.set('place', names.slice(0, 9000));
  assert.ok(map.href.length > 20000);
  const address = reportAddress(map.href),
    kept = new URL(address);
  assert.ok(address.length <= 20000);
  assert.equal(kept.searchParams.get('volume'), '13');
  assert.equal(kept.searchParams.get('zoom'), '7');
  assert.equal(kept.searchParams.has('collector'), false);
  assert.equal(kept.searchParams.get('omitted').split(',')[0], 'collector');
  const r = receiver();
  assert.equal(r.send({ ...submission, pageUrl: address }).ok, true);
  assert.equal(shown(r.rows[0][3]), address);
  // A page from before this change still sends the whole address.
  const old = receiver();
  assert.equal(old.send({ ...submission, pageUrl: map.href }).ok, true);
  assert.equal(shown(old.rows[0][3]), map.href.slice(0, 20000));
});
test('only the longest filters are left out of a report address', () => {
  const long = '1'.repeat(30000);
  assert.equal(reportAddress(submission.pageUrl), submission.pageUrl);
  assert.equal(
    reportAddress(`https://dhc.lu.lv/teikas/dati/?type=13.01#network&selection=${long}`),
    'https://dhc.lu.lv/teikas/dati/?type=13.01&omitted=selection#network',
  );
  assert.equal(
    reportAddress(
      'https://dhc.lu.lv/teikas/teksti/?q=Dievs&' +
        Array.from({ length: 3000 }, (_, i) => `theme=${i}`).join('&'),
    ),
    'https://dhc.lu.lv/teikas/teksti/?q=Dievs&omitted=theme',
  );
  assert.equal(reportAddress('https://dhc.lu.lv/teikas/#' + long), 'https://dhc.lu.lv/teikas/');
});

test('text of a visitor is stored as written, whatever it looks like', () => {
  for (const description of [
    '00123',
    '12.05.2026',
    '10:30',
    '1e5 and more',
    '-5 or so',
    '=1+1+1',
    'plain text',
  ]) {
    const r = receiver();
    assert.equal(r.send({ ...submission, description }).ok, true, description);
    // The apostrophe is what makes the sheet keep a cell as text; the sheet does not show it.
    assert.deepEqual(
      [2, 3, 5].map((column) => r.rows[0][column].startsWith("'")),
      [true, true, true],
      description,
    );
    assert.equal(shown(r.rows[0][2]), description);
  }
});
test('a retry of a stored report is recognised without the sheet and without the lock', () => {
  const r = receiver();
  assert.equal(r.send(submission).ok, true);
  assert.deepEqual(r.used, { sheet: 1, locks: 1 });
  for (let i = 0; i < 5; i++) assert.equal(r.send(submission).ok, true);
  assert.deepEqual(r.used, { sheet: 1, locks: 1 });
  assert.equal(r.rows.length, 1);
  // When the memory of the script has forgotten the ID, the sheet still finds the report.
  r.cache.clear();
  assert.equal(r.send(submission).ok, true);
  assert.deepEqual(r.used, { sheet: 2, locks: 2 });
  assert.equal(r.rows.length, 1);
});
test('a request over the limit of the minute is turned away before the sheet and the lock', () => {
  const r = receiver();
  for (let i = 0; i < 30; i++)
    r.send({ ...submission, requestId: `12345678-1234-1234-1234-${String(i).padStart(12, '0')}` });
  const before = { ...r.used };
  for (let i = 30; i < 40; i++)
    assert.equal(
      r.send({ ...submission, requestId: `12345678-1234-1234-1234-${String(i).padStart(12, '0')}` })
        .ok,
      false,
    );
  assert.deepEqual(r.used, before);
  assert.equal(r.rows.length, 30);
  // A retry of a report that was stored still gets its answer.
  assert.equal(
    r.send({ ...submission, requestId: '12345678-1234-1234-1234-000000000007' }).ok,
    true,
  );
});
