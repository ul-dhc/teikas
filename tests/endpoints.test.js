import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  expectedStatsVersion,
  isScriptEndpoint,
  isStatsOrigin,
  statsAddress,
} from '../src/lib/endpoints.js';

test('a form goes only to a Google Apps Script web app', () => {
  assert.equal(isScriptEndpoint('https://script.google.com/macros/s/AKfycby-_x1/exec'), true);
  for (const url of [
    'http://script.google.com/macros/s/AKfycb/exec',
    'https://script.google.com/macros/s/AKfycb/dev',
    'https://script.google.com/macros/s/AKfycb/exec?x=1',
    'https://script.google.com.evil.example/macros/s/AKfycb/exec',
    'https://evil.example/macros/s/AKfycb/exec',
    'https://script.google.com/macros/s//exec',
    '',
    undefined,
    null,
  ])
    assert.equal(isScriptEndpoint(url), false, String(url));
});
test('the statistics page is opened at the address of the site or a local server', () => {
  for (const origin of ['https://dhc.lu.lv', 'http://localhost:4321', 'http://127.0.0.1:8080'])
    assert.equal(isStatsOrigin(origin), true, origin);
  for (const origin of [
    'http://dhc.lu.lv',
    'https://ul-dhc.github.io',
    'https://dhc.lu.lv.evil.example',
    'https://evil.example',
    'http://localhost',
    'http://localhost.evil.example:80',
    '',
  ])
    assert.equal(isStatsOrigin(origin), false, origin);
  assert.ok(isStatsOrigin(new URL(statsAddress).origin));
});
test('the gateway answers at the same origins as the page offers its form', () => {
  const sent = [];
  const context = vm.createContext({
    Date,
    console,
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => undefined }) },
    CacheService: { getScriptCache: () => ({ get() {}, put() {}, remove() {} }) },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 1 },
      createHtmlOutput: (html) => {
        sent.push(html);
        return { setXFrameOptionsMode: () => ({}) };
      },
    },
  });
  vm.runInContext(readFileSync('scripts/feedback/Stats.gs', 'utf8'), context);
  const answers = (origin) => {
    sent.length = 0;
    context.statsPost({
      action: 'stats-read',
      clientUrl: `${origin}/teikas/stats/`,
      requestId: '12345678-1234-1234-1234-123456789abc',
    });
    // An origin the gateway serves goes on to the password check and answers 'setup' (none is set here).
    return /"code":"setup"/.test(sent[0]);
  };
  for (const origin of [
    'https://dhc.lu.lv',
    'http://localhost:4321',
    'http://127.0.0.1:8080',
    'http://dhc.lu.lv',
    'https://ul-dhc.github.io',
    'https://evil.example',
    'http://localhost',
  ])
    assert.equal(answers(origin), isStatsOrigin(origin), origin);
});
test('the page expects the version that Stats.gs reports', () => {
  const source = readFileSync('scripts/feedback/Stats.gs', 'utf8');
  assert.equal(Number(source.match(/^const STATS_VERSION = (\d+);/m)[1]), expectedStatsVersion);
});
