// The map opens on Latvia, not on the box around every place in the data: a few tales name
// Pskov and St Petersburg, which pulled that box far out and left Latvia small in the middle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { latviaBounds } from '../src/map/latvia-view.ts';
import { read } from './source-files.js';
import { compactCode } from './compact.js';
import { builtMapData } from './built-data.js';

const [[west, south], [east, north]] = latviaBounds;
const data = builtMapData();

test('the opening view is a box around Latvia', () => {
  // Latvia reaches about 21.0-28.2 E and 55.7-58.0 N.
  assert.ok(west >= 20.5 && west <= 21.1, `west ${west}`);
  assert.ok(east >= 28.2 && east <= 28.8, `east ${east}`);
  assert.ok(south >= 55.2 && south <= 55.7, `south ${south}`);
  assert.ok(north >= 57.9 && north <= 58.5, `north ${north}`);
});

test('nearly every place and tale of the data lies inside that box', () => {
  // The few outside are named places beyond the border. Many more would mean a wrong box
  // (longitude and latitude swapped, a typo) or wrong coordinates in the data.
  const inside = ([lng, lat]) => lng >= west && lng <= east && lat >= south && lat <= north;
  for (const [name, features] of [
    ['legends', data.legends.features],
    ['places', data.places.features],
  ]) {
    const outside = features.filter((feature) => !inside(feature.geometry.coordinates));
    assert.ok(
      outside.length <= features.length * 0.01,
      `${outside.length} of ${features.length} ${name} lie outside the box`,
    );
  }
});

test('the map opens on that box, and so does the "Reset to Latvia" button', () => {
  const code = compactCode(read('src/map/main.ts'));
  assert.ok(code.includes('constresetExtent=()=>map.fitBounds(latviaBounds,'));
  assert.ok(
    code.includes("if(!params.has('lng')&&!params.has('lat')&&!selectedId)resetExtent();"),
    'a link without a position opens on Latvia',
  );
  assert.ok(
    code.includes("centerMapButton.addEventListener('click',resetExtent);"),
    'the button returns to the same view',
  );
});
