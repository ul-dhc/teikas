// The points of the map, derived from the catalogue when the site is built: where each place is,
// and which tales are drawn at it. Nothing is stored between builds, so the map cannot show an
// older state of the corpus than the other pages do.

/**
 * @typedef {{ latitude: number, longitude: number }} Coordinates
 * @typedef {{ id: string, name: string, coordinates: Coordinates | null, legendCount: number }} CorpusPlace
 * @typedef {{ id: string, volume: string, placeId: string | null, originalCoordinates: Coordinates | null,
 *   title: { lv: string | null, de: string | null }, chapter: { lv: string | null, de: string | null } }} CorpusLegend
 */

// Where a tale is drawn: at its own coordinates if it has some, otherwise at its place. A tale
// without a place that has coordinates is not drawn, even if the workbook gives it coordinates
// ('none'): the map shows places, and its filters and counts rest on them.
/** @param {{ places: CorpusPlace[], legends: CorpusLegend[] }} corpus */
export function deriveMapPoints({ places, legends }) {
  const located = new Map(
    places.filter((place) => place.coordinates).map((place) => [place.id, place]),
  );
  const named = new Map(places.map((place) => [place.id, place]));
  const idsByPlace = new Map();
  for (const legend of legends) {
    if (!legend.placeId || !located.has(legend.placeId)) continue;
    idsByPlace.set(legend.placeId, [...(idsByPlace.get(legend.placeId) ?? []), legend.id]);
  }
  const point = ({ longitude, latitude }) => ({
    type: 'Point',
    coordinates: [longitude, latitude],
  });
  const properties = (legend, place, coordinateSource) => ({
    id: legend.id,
    placeId: place?.id ?? legend.placeId ?? '',
    placeName: place?.name ?? '',
    titleLv: legend.title?.lv ?? '',
    titleDe: legend.title?.de ?? '',
    themeLv: legend.chapter?.lv ?? '',
    themeDe: legend.chapter?.de ?? '',
    volume: legend.volume ?? '',
    coordinateSource,
  });
  const mapped = [];
  const unmapped = [];
  for (const legend of legends) {
    const place = legend.placeId ? located.get(legend.placeId) : null;
    if (!place) {
      unmapped.push(properties(legend, legend.placeId ? named.get(legend.placeId) : null, 'none'));
      continue;
    }
    const own = legend.originalCoordinates;
    mapped.push({
      type: 'Feature',
      id: legend.id,
      geometry: point(own ?? place.coordinates),
      properties: properties(legend, place, own ? 'original' : 'place'),
    });
  }
  /** @param {CorpusPlace} place @returns {import('./types').PlaceFeature} */
  const placeFeature = (place) => ({
    type: 'Feature',
    id: place.id,
    geometry: point(place.coordinates),
    properties: {
      id: place.id,
      name: place.name,
      count: place.legendCount,
      legendIds: (idsByPlace.get(place.id) ?? []).join(','),
    },
  });
  return {
    places: [...located.values()].map(placeFeature),
    legends: mapped,
    unmappedLegends: unmapped,
    unmappedPlaceCount: places.length - located.size,
  };
}
