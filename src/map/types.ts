// Shapes of the map data (map/data.ts) and of the network built from it.
export type PlaceGeography = {
  verification: string;
  precision: string;
  displayStatus: string;
  coordinateSource: string;
  reason: string;
  // 'area': the source names an area, not a point. 'ambiguous': several places fit the name.
  mapUncertainty?: { kind: 'none' | 'area' | 'ambiguous'; reason: string };
  nameEvidence?: Array<{ name: string; code: string; kind: string; sourceUrl: string }>;
  authority: {
    name: string;
    id: number;
    featureType: string;
    sourceUrl: string;
    coordinateSystem: string;
  } | null;
};
export type PlaceProperties = {
  id: string;
  name: string;
  count: number;
  legendIds: string;
  geography?: PlaceGeography;
};

export type LegendProperties = {
  id: string;
  placeId: string;
  placeName: string;
  titleLv: string;
  titleDe: string;
  themeLv: string;
  themeDe: string;
  volume: string;
  translation: string;
  collectorId: string;
  narratorId: string;
  collector: string;
  narrator: string;
  year: string | null;
  // Where the point of the tale is: its own coordinates, its place, or nowhere (an unmapped tale).
  coordinateSource: 'original' | 'place' | 'none';
};

// What the map derives from the catalogue alone (map/derive.js); the rest of LegendProperties is added from lib/data.
export type LegendPoint = Omit<
  LegendProperties,
  'collector' | 'narrator' | 'collectorId' | 'narratorId' | 'year' | 'translation'
>;

export type PlaceFeature = {
  type: 'Feature';
  id: string;
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: PlaceProperties;
};

export type FeatureCollection = {
  type: 'FeatureCollection';
  features: any[];
};

export type NetworkNode = {
  kind?: string;
  illustrative?: boolean;
  id: string;
  name: string;
  coordinates: [number, number];
  count: number;
  connectionCount: number;
  plotCount: number;
  dominantTheme: string;
  collectors?: Array<{ id: string; name: string; count: number }>;
  themes: Array<[string, number]>;
  plots: Array<[string, number]>;
  legendIds: string[];
  color: string;
};

export type NetworkEdge = {
  count?: number;
  legendIds?: string[];
  id: string;
  fromId: string;
  toId: string;
  strength: number;
  sharedCount: number;
  strongest: Array<{ key?: string; plot: string; from: number; to: number; weight: number }>;
  coordinates: number[][];
};

export type MapDataset = {
  places: { type: 'FeatureCollection'; features: PlaceFeature[] };
  legends: FeatureCollection;
  unmappedLegends: LegendProperties[];
  unmappedPlaceCount: number;
  unmappedLegendCount: number;
};
