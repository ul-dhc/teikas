import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Flicker when the filters of the map page are folded: black, map, black, map, many times.
// Cause: setting a new size empties the WebGL canvas. MapLibre's own observer redraws in the
// same task, but our code called `map.resize()` alone, so the redraw came one frame later and
// that frame showed the dark stage. The observer of the filter panel did it on every frame of
// the 0.2 s animation, because it also fires when only the width changes. Only a browser shows
// the flicker; this test keeps the two code rules that remove it.
const source = readFileSync('src/map/main.ts', 'utf8');

test('the map is never resized without being redrawn in the same task', () => {
  const calls = [...source.matchAll(/\bmap\.resize\(/g)];
  assert.equal(calls.length, 1, 'only the resizeMap helper may call map.resize()');

  const helper = source.match(
    /const resizeMap = \(\) => \{\s*map\.resize\(\);\s*map\.redraw\(\);\s*\};/,
  );
  assert.ok(helper, 'resizeMap must call map.resize() and then map.redraw() directly after it');
  assert.equal(calls[0].index > helper.index, true);
  assert.equal(calls[0].index < helper.index + helper[0].length, true);
});

test('every place that resized the map now uses the helper', () => {
  // Two callers of the helper that waits for the layout (fullscreen, folding the filters) and
  // three frames that resize: that helper, the media-query change and the header observer.
  assert.equal([...source.matchAll(/\bresizeMapAfterLayout\(\)/g)].length, 2);
  assert.equal([...source.matchAll(/requestAnimationFrame\(resizeMap\)/g)].length, 3);
  assert.ok(!/requestAnimationFrame\(\(\) => map\.resize\(\)\)/.test(source));
});

test('the header and filter observer resizes only when the reserved height changed', () => {
  const body = source.match(/const sizeCompactMap = \(\) => \{([\s\S]*?)\n\};/);
  assert.ok(body, 'sizeCompactMap must exist');
  const compare = body[1].indexOf("getPropertyValue('--compact-map-offset') === offset");
  const resize = body[1].indexOf('requestAnimationFrame(resizeMap)');
  assert.ok(compare >= 0, 'sizeCompactMap must compare the new offset with the stored one');
  assert.ok(resize > compare, 'the resize must come after that comparison, not before it');
  assert.match(body[1].slice(compare, resize), /return;/);
});
