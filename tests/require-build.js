// Loaded before every test file (npm test: node --test --import ./tests/require-build.js).
// Many tests read the built pages in build/. Without this check they pass against whatever build
// is there, which may be older than the source, and fail on a clean checkout with "no such file".
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const sources = ['src', 'teikas_json', 'public', 'astro.config.mjs', 'package-lock.json'];
const newest = (path) => {
  const stat = statSync(path);
  return stat.isDirectory()
    ? Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))))
    : stat.mtimeMs;
};

if (!existsSync('build/index.html')) {
  console.error('There is no build/ yet. Run "npm run build" first, then the tests.');
  process.exit(1);
}
const built = statSync('build/index.html').mtimeMs;
const changed = sources.filter((path) => existsSync(path) && newest(path) > built);
if (changed.length) {
  console.error(
    `build/ is older than ${changed.join(', ')}, so the tests would check an outdated site. Run "npm run build" first.`,
  );
  process.exit(1);
}
