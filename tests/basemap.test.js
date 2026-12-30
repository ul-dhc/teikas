import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNorthernEurope, files, minimum } from '../scripts/fetch-basemap.mjs';

const committed = JSON.parse(readFileSync('public/data/map/northern-europe.json', 'utf8'));
const point = (properties) => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [24, 57] },
});
const line = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'LineString',
    coordinates: [
      [24, 57],
      [25, 58],
    ],
  },
};
const many = (feature, count = 200) => ({ features: Array.from({ length: count }, () => feature) });
const download = (admin = 'Latvia') => ({
  countries: many(point({ ADMIN: admin }), 20),
  coast: many(line),
  boundaries: many(line),
  rivers: many(line),
  lakes: many(line),
  cities: many(point({ name: 'Rīga', scalerank: 1 })),
});

test('the layers keep the features of the region and name each kind', () => {
  assert.deepEqual(Object.keys(files), Object.keys(download()));
  const result = buildNorthernEurope(download());
  assert.deepEqual(Object.keys(result), [
    'land',
    'coast',
    'boundaries',
    'rivers',
    'lakes',
    'cities',
  ]);
  assert.equal(result.land.features[0].properties.name, 'Latvia');
  assert.equal(result.cities.features[0].properties.rank, 1);
});

test('a download whose property names changed is refused instead of written as an empty layer', () => {
  assert.throws(() => buildNorthernEurope(download('Latvija')), /Too few features: land 0/);
  const far = {
    ...download(),
    coast: many({
      ...line,
      geometry: {
        type: 'LineString',
        coordinates: [
          [100, 10],
          [101, 11],
        ],
      },
    }),
  };
  assert.throws(() => buildNorthernEurope(far), /coast 0/);
});

test('the committed background is as complete as a new one has to be', () => {
  assert.deepEqual(Object.keys(committed), [
    'land',
    'coast',
    'boundaries',
    'rivers',
    'lakes',
    'cities',
  ]);
  for (const [layer, count] of Object.entries(minimum))
    assert.ok(committed[layer].features.length >= count, layer);
});
