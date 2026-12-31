import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bug 23: on a phone the map showed two "i" buttons one above the other, and the text of the
// sources lay over the place names of the map. These tests read the sources, because the fix
// sits in a CSS rule and in a few lines of the map script (src/map/sources-control.ts).
const mobileCss = readFileSync('src/styles/mobile.css', 'utf8');
const mapScript = readFileSync('src/map/main.ts', 'utf8');
const sourcesControl = readFileSync('src/map/sources-control.ts', 'utf8');

test('the "i" button of the map sources keeps its own height on narrow screens', () => {
  // mobile.css gives every button and summary a minimum height of 44px. The "i" button of
  // MapLibre is a summary drawn 24px high with its icon once, so 44px repeats the icon.
  assert.match(mobileCss, /:is\(\s*button,\s*summary,[^)]*\)\s*\{\s*min-height:\s*44px/);
  const rule = mobileCss.match(
    /([^{}]*\.maplibregl-ctrl-attrib-button)\s*\{\s*min-height:\s*0;\s*\}/,
  );
  assert.ok(rule, 'a rule must reset min-height for .maplibregl-ctrl-attrib-button');
  // The rule has to win over the 44px one: that one is a root plus one class (:is takes the
  // most specific of its list), so this one needs a root and at least two classes.
  const classes = rule[1].match(/\.[\w-]+/g) || [];
  assert.ok(rule[1].includes(':root') && classes.length >= 2, rule[1].trim());
});

test('on a small map the sources start closed, and only once', () => {
  assert.match(mapScript, /addSourcesControl\(map, page\)/);
  assert.ok(
    !mapScript.includes('AttributionControl'),
    'the map page adds the control through sources-control.ts',
  );
  // MapLibre opens a compact attribution when its text first appears.
  assert.match(sourcesControl, /new MutationObserver/);
  assert.match(sourcesControl, /classList\.contains\('maplibregl-compact-show'\)/);
  assert.match(sourcesControl, /getCanvasContainer\(\)\.offsetWidth <= 640/);
  assert.match(sourcesControl, /classList\.remove\('maplibregl-compact-show'\)/);
  // Once: after the first opening the observer stops, so the "i" button can open them.
  assert.match(sourcesControl, /\.disconnect\(\)/);
});
