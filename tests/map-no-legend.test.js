import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The map page used to carry a small pill at the bottom left ("Viens punkts = viena teika",
// "Ārējais aplis = vieta; ..."). The map script hid it in every one of the five view modes, so
// it was only visible in the first frames before the script ran, then it vanished. The whole
// element is gone. These tests read the built page and the sources, so that it does not come
// back as a half-removed leftover (markup without script, or styles for nothing).
const page = readFileSync('build/karte/index.html', 'utf8');
const mapScript = readFileSync('src/map/main.ts', 'utf8');
const mapStyle = readFileSync('src/map/style.css', 'utf8');
const dictionary = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));

test('the built map page has no legend pill', () => {
  assert.ok(!page.includes('data-map-legend'));
  assert.ok(!page.includes('map-legend'));
  assert.ok(!page.includes('point-key'));
  assert.ok(!page.includes('overlap-key'));
  assert.ok(!page.includes('Viens punkts'));
});

test('the map script no longer looks for the legend pill', () => {
  // `querySelector(...)!.dataset` on a missing element would stop the script at the mode switch.
  assert.ok(!mapScript.includes('data-map-legend'));
  assert.ok(!mapScript.includes('.point-key'));
  assert.ok(!mapScript.includes('.overlap-key'));
  assert.ok(!mapScript.includes('syncPointStyleText'));
});

test('the map stylesheet has no rules for the legend pill', () => {
  for (const name of ['map-legend', 'point-key', 'point-dot', 'overlap-key']) {
    assert.ok(!mapStyle.includes(name), `${name} is still styled`);
  }
});

test('the dictionary has no texts for the legend pill', () => {
  const left = Object.keys(dictionary).filter((key) =>
    [
      'map.legendTitle',
      'map.oneLegendPoint',
      'map.overlapNote',
      'map.rayLegend',
      'map.rayExplanation',
      'map.bubbleLegend',
      'map.bubbleExplanation',
    ].includes(key),
  );
  assert.deepEqual(left, []);
});

test('the point style choice that stays on the map is still wired up', () => {
  // The legend followed the choice between rays and bubbles. The choice itself stays: it moves
  // the map layers and the address of the page.
  assert.match(mapScript, /\[data-point-style-choice\] input\[name="point-style"\]/);
  assert.match(mapScript, /syncPointStyleLayers\(\)/);
  assert.match(mapScript, /url\.searchParams\.set\('pointStyle', pointStyle\)/);
  assert.ok(page.includes('data-point-style-choice'));
});
