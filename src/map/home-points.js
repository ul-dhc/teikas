// The small map of Latvia on the home page: one dot for each place of the collection, placed on
// a drawing of 1000 x 520 units that shows the area between these coordinates.
export const homeMapSize = { width: 1000, height: 520 };
const bounds = { minLon: 20.85, maxLon: 28.35, minLat: 55.65, maxLat: 58.15 };
const padding = 22;
const round = (value) => Number(value.toFixed(1));

/** @param {{ id: string, legendCount: number, coordinates: { latitude: number, longitude: number } | null }[]} places */
export function homeMapPoints(places) {
  const { width, height } = homeMapSize;
  return places
    .filter(
      ({ coordinates }) =>
        coordinates &&
        coordinates.longitude >= bounds.minLon &&
        coordinates.longitude <= bounds.maxLon &&
        coordinates.latitude >= bounds.minLat &&
        coordinates.latitude <= bounds.maxLat,
    )
    .map(({ id, legendCount, coordinates }) => ({
      x: round(
        padding +
          ((coordinates.longitude - bounds.minLon) / (bounds.maxLon - bounds.minLon)) *
            (width - padding * 2),
      ),
      y: round(
        padding +
          ((bounds.maxLat - coordinates.latitude) / (bounds.maxLat - bounds.minLat)) *
            (height - padding * 2),
      ),
      count: legendCount,
      id,
    }));
}
