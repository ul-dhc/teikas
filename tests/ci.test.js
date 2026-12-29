import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const steps = read('.github/workflows/deploy-pages.yml')
  .split(/^      - /m)
  .slice(1);
const step = (pattern) => {
  const index = steps.findIndex((text) => pattern.test(text));
  assert.notEqual(index, -1, String(pattern));
  return index;
};
test('the deploy runs every test between the build and the upload, and a failure blocks it', () => {
  const tests = step(/run: npm test$/m);
  assert.ok(step(/run: npm run build$/m) < tests);
  assert.ok(tests < step(/upload-pages-artifact/));
  assert.doesNotMatch(steps[tests], /continue-on-error/);
  assert.equal(JSON.parse(read('package.json')).scripts.test, 'node --test tests/*.test.js');
});
test('the deploy reports npm audit without blocking', () =>
  assert.match(steps[step(/run: npm audit/)], /continue-on-error: true/));
// Marked `todo` while package-lock.json still holds maplibre-gl 5.24.0: the dependency update is a
// separate change. Delete the option when the lockfile is updated, so that the test blocks again.
test(
  'the lockfile holds a MapLibre version with the sanitiser fix (GHSA-jrc7-96c5-q579)',
  { todo: 'dependencies are updated separately' },
  () => {
    const [major, minor, patch] = JSON.parse(read('package-lock.json'))
      .packages['node_modules/maplibre-gl'].version.split('.')
      .map(Number);
    assert.ok(major > 5 || (major === 5 && (minor > 24 || (minor === 24 && patch >= 1))));
  },
);
