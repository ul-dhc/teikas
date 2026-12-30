// Data of the map page: places and tales from the generated data/map-data.json
// (scripts/generate-map-data.mjs), completed with names, years and ids from lib/data.
import raw from '../data/map-data.json';
import {
  legendsById,
  legendYear,
  collectorsById,
  narratorsById,
  displayPersonName,
} from '../lib/data';
import type { MapDataset, LegendProperties } from './types';
// JSON cannot retain GeoJSON's literal discriminants or coordinate tuple types.
// The exploration tests verify source IDs, coordinates and the unlocated split.
const dataset = raw as unknown as MapDataset;
// The collector and narrator names, ids and year are taken from the catalogue,
// so the map shows them the same way as the rest of the site.
const enrich = (properties: LegendProperties): LegendProperties => {
  const legend = legendsById.get(properties.id);
  const collector = legend
    ? displayPersonName(collectorsById.get(legend.collectorId))
    : properties.collector;
  const narrator = legend?.narratorId
    ? displayPersonName(narratorsById.get(legend.narratorId))
    : '';
  return {
    ...properties,
    collector,
    narrator,
    year: legend ? legendYear(legend) || null : properties.year,
    // An id goes only with a name that is shown: the unknown collector and narrator have neither.
    collectorId: collector ? legend?.collectorId || '' : '',
    narratorId: narrator ? legend?.narratorId || '' : '',
    translation: legend?.text.de ? 'translated' : 'latvian-only',
  };
};
export const mapData: MapDataset = {
  ...dataset,
  networks: {},
  legends: {
    ...dataset.legends,
    features: dataset.legends.features.map((feature) => ({
      ...feature,
      properties: enrich(feature.properties),
    })),
  },
  unmappedLegends: dataset.unmappedLegends.map(enrich),
};
