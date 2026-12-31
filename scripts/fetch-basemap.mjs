// npm run basemap:fetch: downloads the Natural Earth files of northern Europe and writes the
// background of the map, public/data/map/northern-europe.json. The background does not depend
// on the corpus; run this only when the background itself is to change.
// The files come from a fixed release of Natural Earth, so two runs give the same result.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const release = 'v5.1.2';
const folder = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${release}/geojson/`;
export const files = {
  countries: 'ne_50m_admin_0_countries.geojson',
  coast: 'ne_50m_coastline.geojson',
  boundaries: 'ne_50m_admin_1_states_provinces_lines.geojson',
  rivers: 'ne_50m_rivers_lake_centerlines.geojson',
  lakes: 'ne_50m_lakes.geojson',
  cities: 'ne_10m_populated_places_simple.geojson',
};
const target = new URL('../public/data/map/northern-europe.json', import.meta.url);

const region = { west: -25, east: 50, south: 47, north: 72 };
const countryNames = new Set([
  'Belarus',
  'Belgium',
  'Denmark',
  'Estonia',
  'Finland',
  'Germany',
  'Iceland',
  'Ireland',
  'Latvia',
  'Lithuania',
  'Netherlands',
  'Norway',
  'Poland',
  'Russia',
  'Sweden',
  'Ukraine',
  'United Kingdom',
]);
// What a correct result holds at least. A file whose property names changed gives an empty layer.
export const minimum = { land: 17, coast: 80, boundaries: 80, rivers: 40, lakes: 50, cities: 30 };

const inRegion = ([longitude, latitude]) =>
  longitude >= region.west &&
  longitude <= region.east &&
  latitude >= region.south &&
  latitude <= region.north;
const anyInRegion = (coordinates) =>
  typeof coordinates[0] === 'number' ? inRegion(coordinates) : coordinates.some(anyInRegion);
const collection = (features) => ({ type: 'FeatureCollection', features });

/** The layers of the map from the six Natural Earth files (parsed GeoJSON, by the names in `files`). */
export function buildNorthernEurope(data) {
  const inside = (layer) =>
    collection(layer.features.filter((f) => anyInRegion(f.geometry.coordinates)));
  const northernEurope = {
    land: collection(
      data.countries.features
        .filter((feature) => countryNames.has(feature.properties.ADMIN))
        .map((feature) => ({
          type: 'Feature',
          properties: { name: feature.properties.ADMIN },
          geometry: feature.geometry,
        })),
    ),
    coast: inside(data.coast),
    boundaries: inside(data.boundaries),
    rivers: inside(data.rivers),
    lakes: inside(data.lakes),
    cities: collection(
      data.cities.features
        .filter((f) => inRegion(f.geometry.coordinates) && Number(f.properties.scalerank) <= 3)
        .map((feature) => ({
          type: 'Feature',
          properties: { name: feature.properties.name, rank: feature.properties.scalerank },
          geometry: feature.geometry,
        })),
    ),
  };
  const short = Object.entries(minimum).filter(
    ([layer, count]) => northernEurope[layer].features.length < count,
  );
  if (short.length)
    throw new Error(
      `The background is not written. Too few features: ${short
        .map(
          ([layer, count]) =>
            `${layer} ${northernEurope[layer].features.length} (at least ${count})`,
        )
        .join(', ')}. Did Natural Earth change its files?`,
    );
  return northernEurope;
}

async function download(name) {
  const url = folder + files[name];
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = Object.fromEntries(
    await Promise.all(Object.keys(files).map(async (name) => [name, await download(name)])),
  );
  const northernEurope = buildNorthernEurope(data);
  await writeFile(target, `${JSON.stringify(northernEurope)}\n`);
  console.log(
    `Wrote the background from Natural Earth ${release}: ${Object.entries(northernEurope)
      .map(([layer, { features }]) => `${layer} ${features.length}`)
      .join(', ')}.`,
  );
}
