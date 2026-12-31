import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveMapPoints } from '../src/map/derive.js';
import { homeMapPoints, homeMapSize } from '../src/map/home-points.js';

const read = (name) => JSON.parse(readFileSync(`teikas_json/${name}.json`, 'utf8'));
const legends = read('legends');
const places = read('places');
const derived = deriveMapPoints({ places, legends });

const place = (id, coordinates, legendCount = 1) => ({
  id,
  name: `Vieta ${id}`,
  coordinates,
  legendCount,
});
const legend = (id, placeId, originalCoordinates = null) => ({
  id,
  volume: '13',
  placeId,
  originalCoordinates,
  title: { lv: `Nosaukums ${id}`, de: null },
  chapter: { lv: 'Nodaļa', de: 'Kapitel' },
});
const at = (longitude, latitude) => ({ longitude, latitude });

test('a tale is drawn at its own coordinates, otherwise at its place', () => {
  const result = deriveMapPoints({
    places: [place('a', at(24, 57), 2)],
    legends: [legend('1', 'a'), legend('2', 'a', at(25, 58))],
  });
  assert.deepEqual(
    result.legends.map((f) => [f.id, f.geometry.coordinates, f.properties.coordinateSource]),
    [
      ['1', [24, 57], 'place'],
      ['2', [25, 58], 'original'],
    ],
  );
  assert.equal(result.places[0].properties.legendIds, '1,2');
  assert.equal(result.places[0].properties.count, 2);
});

test('a tale whose place has no coordinates is not drawn, whatever coordinates it has itself', () => {
  const result = deriveMapPoints({
    places: [place('a', at(24, 57)), place('b', null)],
    legends: [legend('1', 'b', at(25, 58)), legend('2', null, at(25, 58)), legend('3', 'a')],
  });
  assert.deepEqual(
    result.legends.map((f) => f.id),
    ['3'],
  );
  assert.deepEqual(
    result.unmappedLegends.map((p) => [p.id, p.placeId, p.placeName, p.coordinateSource]),
    [
      ['1', 'b', 'Vieta b', 'none'],
      ['2', '', '', 'none'],
    ],
  );
  assert.equal(result.unmappedPlaceCount, 1);
});

test('every tale of the corpus is on the map or unmapped, once', () => {
  const ids = [...derived.legends.map((f) => f.id), ...derived.unmappedLegends.map((p) => p.id)];
  assert.equal(new Set(ids).size, legends.length);
  assert.deepEqual([...ids].sort(), legends.map((item) => item.id).sort());
  // The tales of each place add up to the tales on the map.
  const listed = derived.places.flatMap((f) => f.properties.legendIds.split(',').filter(Boolean));
  assert.deepEqual([...listed].sort(), derived.legends.map((f) => f.id).sort());
  for (const feature of derived.places) {
    const count = feature.properties.legendIds ? feature.properties.legendIds.split(',').length : 0;
    assert.equal(count, feature.properties.count, feature.properties.name);
  }
  assert.equal(derived.places.length + derived.unmappedPlaceCount, places.length);
});

test('only the unmapped tales have no coordinate source', () => {
  assert.ok(derived.unmappedLegends.every((p) => p.coordinateSource === 'none'));
  assert.ok(
    derived.legends.every((f) => ['original', 'place'].includes(f.properties.coordinateSource)),
  );
  // The derived points carry nothing that lib/data computes: the year, the people and the translation.
  for (const key of ['year', 'collector', 'narrator', 'collectorId', 'narratorId', 'translation'])
    assert.ok(!(key in derived.legends[0].properties), key);
});

test('the home map has a dot for every located place inside the drawing', () => {
  const points = homeMapPoints(places);
  assert.ok(points.length > 500);
  for (const { x, y, count, id } of points) {
    assert.ok(x > 0 && x < homeMapSize.width && y > 0 && y < homeMapSize.height, id);
    assert.equal(count, places.find((item) => item.id === id).legendCount);
  }
  assert.equal(new Set(points.map((point) => point.id)).size, points.length);
  assert.deepEqual(homeMapPoints([place('x', null), place('y', at(0, 0))]), []);
});
