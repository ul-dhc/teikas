import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('build/index.html', 'utf8');

test('the date box of the daily legend holds a date field that ends today', () => {
  const box = html.match(/<div class="daily-icon".*?<\/div>/s)?.[0] ?? '';
  const field = box.match(/<input[^>]*data-daily-date[^>]*>/)?.[0] ?? '';
  assert.match(field, /type="date"/);
  const today = field.match(/ value="(\d{4}-\d{2}-\d{2})"/)?.[1];
  assert.ok(today);
  assert.ok(field.includes(`max="${today}"`));
  assert.ok(box.includes(`<time datetime="${today}"`));
});
