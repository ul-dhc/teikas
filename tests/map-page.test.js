import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterParams } from '../src/map/filter-url.js';
import { compactCode } from './compact.js';
import { builtMapData } from './built-data.js';

// The source is compared without formatting, so the patterns below have no spaces.
const source = compactCode(readFileSync('src/map/main.ts', 'utf8')),
  map = builtMapData();
const records = [
  ...map.legends.features.map((feature) => feature.properties),
  ...map.unmappedLegends,
];
const part = (from, to) => {
  const start = source.indexOf(from);
  assert.ok(start >= 0, from);
  return source.slice(start, source.indexOf(to, start));
};
test('leaving out one value of any list filter keeps the address short and restores the same choice', () => {
  for (const field of ['narrator', 'collector', 'placeName', 'themeLv', 'volume']) {
    const options = [...new Set(records.map((record) => record[field]).filter(Boolean))],
      chosen = new Set(options.slice(1));
    const { mode, value } = filterParams(true, chosen, options);
    assert.equal(mode, 'except', field);
    assert.ok(encodeURIComponent(value).length < 400, field);
    const listed = new Set(value.split('|'));
    assert.deepEqual(
      options.filter((option) => !listed.has(option)),
      [...chosen],
      field,
    );
  }
});
test('few chosen values are named directly, and values that no longer exist are kept', () => {
  assert.deepEqual(filterParams(true, new Set(['a']), ['a', 'b', 'c']), {
    mode: 'selection',
    value: 'a',
  });
  assert.deepEqual(filterParams(true, new Set(), ['a', 'b']), { mode: 'selection', value: '' });
  assert.deepEqual(filterParams(true, new Set(['a', 'b', 'old']), ['a', 'b']), {
    mode: 'selection',
    value: 'a|b|old',
  });
  assert.deepEqual(filterParams(true, new Set(['a', 'b']), ['a', 'b']), {
    mode: 'except',
    value: '',
  });
  assert.deepEqual(filterParams(false, new Set(['a']), ['a', 'b']), { mode: '', value: '' });
  assert.match(source, /Mode`\)==='except'\)selectedFilters\[key\]=newSet\(values\.filter/);
});
test('unknown places are an alternative to the chosen places, as in the text browser', () => {
  assert.match(
    source,
    /properties\.placeName\?filterExplicit\.place&&!selectedFilters\.place\.has\(placeValueOf\(properties\)\):!includeUnknownPlace\.checked/,
  );
  assert.match(source, /if\(key==='place'\)includeUnknownPlace\.checked=selectAll/);
});
test('GraphML is built from the current selection, not from the network drawn last', () => {
  const body = part('constexportSelection', 'URL.createObjectURL');
  assert.match(body, /networkGraphml\(selectedNetwork\(\)\.graph/);
  assert.doesNotMatch(body, /networkGraphml\(network(Nodes|Edges)/);
  const exported = compactCode(readFileSync('src/map/export.ts', 'utf8'));
  assert.match(exported, /graph\.nodes\.map/);
  assert.match(exported, /graph\.edges\.map/);
});
test('the network is exported as one GeoJSON collection of points and lines', () => {
  const body = part('constexportSelection', 'URL.createObjectURL');
  assert.match(body, /networkGeoJson\(networkNodes,networkEdges/);
  assert.match(
    compactCode(readFileSync('src/map/export.ts', 'utf8')),
    /constnetworkGeoJson=.*type:'FeatureCollection',relationshipType,features:\[\.\.\.nodes\.map.*element:'node'.*\.\.\.edges\.map.*element:'edge'/,
  );
});
test('opening a legend in the places view keeps its place open', () =>
  assert.match(
    part('constrenderLegend', 'panel.hidden'),
    /selectedPointCenter=mapMode==='places'&&mapped\?.*centerKey:null/,
  ));
test('only the connections of the selected node wait for the animation', () =>
  assert.match(
    source,
    /\?\['case',incident,\['case',\['boolean',\['feature-state','traceDrawn'\]/,
  ));
test('legends do not wait for the background map, and a failed start shows a message', () => {
  assert.doesNotMatch(source, /northern-europe/);
  assert.doesNotMatch(part('conststartMap=()', "map.on('load'"), /await|fetch\(/);
  assert.match(part("map.on('load'", '});'), /try\{startMap\(\);\}catch.*showMapFailure\(\)/);
  assert.match(part('constcreateMap', '};'), /catch\(error\)\{showMapFailure\(\)/);
  const ui = JSON.parse(readFileSync('src/i18n/ui.json', 'utf8'));
  for (const key of ['map.loadFailed', 'map.retry', 'map.accessibleAlternative'])
    for (const lang of ['lv', 'de', 'en']) assert.ok(ui[key]?.[lang], `${key} ${lang}`);
});
