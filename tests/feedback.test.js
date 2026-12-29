import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reportAddress } from '../src/lib/report-address.js';
const code = readFileSync('scripts/feedback/Code.gs', 'utf8');
function receiver() {
  const rows = [],
    cache = new Map();
  let locked = false;
  const sheet = {
    getRange: () => ({
      createTextFinder: (id) => ({
        matchEntireCell: () => ({ findNext: () => rows.some((row) => row[5] === id) }),
      }),
    }),
    appendRow: (row) => rows.push(row),
  };
  const context = vm.createContext({
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }) },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => (locked = true),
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
  return { rows, send, context, locked: () => locked };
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
  assert.equal(r.rows[0][3], submission.pageUrl);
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
  assert.equal(r.rows[0][3], address);
  // A page from before this change still sends the whole address.
  const old = receiver();
  assert.equal(old.send({ ...submission, pageUrl: map.href }).ok, true);
  assert.equal(old.rows[0][3], map.href.slice(0, 20000));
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
