import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadCsv } from '../scripts/fetch-ui-i18n.mjs';
import { appendSummary, warning } from '../scripts/workflow-log.mjs';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const answer = (body, status = 200) => ({ ok: status < 300, status, text: async () => body });
const csv = 'key,lv,de,en\n"a.close","Ciet","Zu","Shut"\n';
// A fake network that gives its answers one after the other; an Error is thrown, not returned.
function network(...answers) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const next = answers[Math.min(calls.length, answers.length) - 1];
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetchImpl, calls };
}
const quick = { pause: 0 };

test('the sheet is downloaded once, with a time limit, and the BOM and the last line feed are handled', async () => {
  const { fetchImpl, calls } = network(answer('\uFEFF' + csv.trimEnd()));
  assert.equal(await downloadCsv('https://example.org/s.csv', { fetchImpl, ...quick }), csv);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.redirect, 'follow');
  assert.ok(calls[0].options.signal instanceof AbortSignal);
});
test('a failed download is tried again and the second answer is used', async () => {
  const { fetchImpl, calls } = network(new TypeError('fetch failed'), answer('', 503), answer(csv));
  assert.equal(await downloadCsv('u', { fetchImpl, ...quick }), csv);
  assert.equal(calls.length, 3);
});
test('after the last attempt the reason is thrown', async () => {
  const { fetchImpl, calls } = network(answer('', 503));
  await assert.rejects(downloadCsv('u', { fetchImpl, attempts: 2, ...quick }), {
    message: 'HTTP 503 after 2 attempts',
  });
  assert.equal(calls.length, 2);
  const timeout = Object.assign(new Error('The operation was aborted'), { name: 'TimeoutError' });
  await assert.rejects(
    downloadCsv('u', { fetchImpl: network(timeout).fetchImpl, attempts: 1, timeout: 5000 }),
    {
      message: 'no answer in 5 s after 1 attempt',
    },
  );
});
test('a page that is not the sheet is not asked for again', async () => {
  const { fetchImpl, calls } = network(answer('<!doctype html><title>Sign in</title>'));
  await assert.rejects(
    downloadCsv('u', { fetchImpl, ...quick }),
    /must start with the columns key, lv, de, en/,
  );
  assert.equal(calls.length, 1);
});
test('more columns to the right of the four are fine', async () => {
  const wide = 'key,lv,de,en,Remark\n"a.close","Ciet","Zu","Shut","x"\n';
  assert.equal(
    await downloadCsv('u', { fetchImpl: network(answer(wide)).fetchImpl, ...quick }),
    wide,
  );
});

test('a warning is an annotation of the run on GitHub, and plain text elsewhere', () => {
  const lines = [];
  warning('Row 2: 50% done\nnext', { GITHUB_ACTIONS: 'true' }, (line) => lines.push(line));
  warning('plain', {}, (line) => lines.push(line));
  assert.deepEqual(lines, [
    '::warning title=Interface translations::Row 2: 50%25 done%0Anext',
    'Warning: plain',
  ]);
});
test('the summary of the job is written only where GitHub gives a file for it', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'summary-')), 'summary.md');
  await appendSummary('first', {});
  await appendSummary('first', { GITHUB_STEP_SUMMARY: file });
  await appendSummary('second', { GITHUB_STEP_SUMMARY: file });
  assert.equal(readFileSync(file, 'utf8'), 'first\nsecond\n');
});
