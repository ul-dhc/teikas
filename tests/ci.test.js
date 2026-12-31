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
  // Every test file is run with the check that build/ is current (tests/require-build.js).
  assert.equal(
    JSON.parse(read('package.json')).scripts.test,
    'node --test --import ./tests/require-build.js tests/*.test.js',
  );
});
test('the deploy reports npm audit without blocking', () =>
  assert.match(steps[step(/run: npm audit/)], /continue-on-error: true/));
test('the lockfile holds a MapLibre version with the sanitiser fix (GHSA-jrc7-96c5-q579)', () => {
  const [major, minor, patch] = JSON.parse(read('package-lock.json'))
    .packages['node_modules/maplibre-gl'].version.split('.')
    .map(Number);
  assert.ok(major > 5 || (major === 5 && (minor > 24 || (minor === 24 && patch >= 1))));
});
test('every action is pinned to a commit, with its version in a comment', () => {
  const uses = [...read('.github/workflows/deploy-pages.yml').matchAll(/uses: (\S+)(.*)/g)];
  assert.ok(uses.length >= 5);
  for (const [, action, rest] of uses) {
    assert.match(action, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, action);
    assert.match(rest, /# v\d+\.\d+\.\d+/, action);
  }
});
test('the build only reads, and the deploy job alone may publish', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  const [head, deploy] = workflow.split(/^ {2}deploy:$/m);
  assert.ok(deploy, 'a deploy job');
  assert.match(head, /^permissions:\n {2}contents: read\n(?! {2}\w)/m);
  assert.doesNotMatch(head, /pages: write|id-token: write/);
  assert.match(deploy, /permissions:\n {6}pages: write\n {6}id-token: write\n/);
});
test('a manual run can build from the committed translations, and a run keeps what it downloaded', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  assert.match(workflow, /download_translations:\n(?: {8}.*\n)*? {8}default: true/);
  const skippable =
    /if: github\.event_name != 'workflow_dispatch' \|\| inputs\.download_translations/;
  for (const pattern of [/i18n:fetch/, /i18n:generate/, /upload-artifact/])
    assert.match(steps[step(pattern)], skippable, String(pattern));
  const kept = steps[step(/upload-artifact/)];
  assert.match(kept, /translations\/ui-translations\.csv/);
  assert.match(kept, /src\/i18n\/ui\.json/);
  assert.ok(step(/i18n:generate/) < step(/upload-artifact/));
  assert.ok(step(/upload-artifact/) < step(/run: npm run build$/m));
});
test('the Python scripts are checked before the build', () => {
  const python = steps[step(/test_checks\.py/)];
  assert.match(python, /garamantas-test\/test_import\.py/);
  assert.ok(step(/test_checks\.py/) < step(/run: npm run build$/m));
});
