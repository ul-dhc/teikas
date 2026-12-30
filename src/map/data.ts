// Data of the map page: the places and the tales of the catalogue as map points (derive.js),
// completed with the names and the year that the rest of the site shows (lib/data).
import {
  legends,
  legendsById,
  places,
  legendYear,
  collectorsById,
  narratorsById,
  displayPersonName,
} from '../lib/data';
import { deriveMapPoints } from './derive.js';
import type { MapDataset, LegendPoint, LegendProperties } from './types';

const points = deriveMapPoints({ places, legends });
// The collector, the narrator and the year come from the catalogue, so the map shows them the same
// way as the rest of the site.
const complete = (base: LegendPoint): LegendProperties => {
  const legend = legendsById.get(base.id)!;
  const collector = displayPersonName(collectorsById.get(legend.collectorId));
  const narrator = legend.narratorId ? displayPersonName(narratorsById.get(legend.narratorId)) : '';
  return {
    ...base,
    collector,
    narrator,
    year: legendYear(legend) || null,
    // An id goes only with a name that is shown: the unknown collector and narrator have neither.
    collectorId: collector ? legend.collectorId : '',
    narratorId: narrator ? legend.narratorId! : '',
    translation: legend.text.de ? 'translated' : 'latvian-only',
  };
};
export const mapData: MapDataset = {
  places: { type: 'FeatureCollection', features: points.places },
  legends: {
    type: 'FeatureCollection',
    features: points.legends.map((feature) => ({
      ...feature,
      properties: complete(feature.properties),
    })),
  },
  unmappedLegends: points.unmappedLegends.map(complete),
  unmappedPlaceCount: points.unmappedPlaceCount,
  unmappedLegendCount: points.unmappedLegends.length,
};
