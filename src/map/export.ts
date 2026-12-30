// Map page: the files of the export buttons. Every function turns the data into the text of a file.
import { csvText } from '../lib/csv';
import type { LegendProperties, NetworkEdge, NetworkNode } from './types';

// The tales of the selection, one row each. The chapter is named as on the map, so two chapters with
// the same title can be told apart.
export const selectionCsv = (
  rows: LegendProperties[],
  chapterName: (row: LegendProperties) => string,
) =>
  csvText([
    [
      'id',
      'place',
      'record_or_source_year',
      'chapter',
      'narrator',
      'collector',
      'volume',
      'translation',
    ],
    ...rows.map((row) => [
      row.id,
      row.placeName,
      row.year || '',
      chapterName(row),
      row.narrator,
      row.collector,
      row.volume,
      row.translation,
    ]),
  ]);

// The tales of the selection as GeoJSON. A tale with no known place is a feature without geometry.
export const selectionGeoJson = (
  mapped: { properties: LegendProperties }[],
  unmapped: LegendProperties[],
) => ({
  type: 'FeatureCollection',
  features: [
    ...mapped,
    ...unmapped.map((properties) => ({ type: 'Feature', geometry: null, properties })),
  ],
});

// The network as one GeoJSON FeatureCollection: a point for every place and a line for every
// connection, told apart by the "element" property. (Two collections side by side in one object
// would not be GeoJSON, and QGIS or geojson.io would refuse the file.)
export const networkGeoJson = (
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  relationshipType: string,
  edgeColor: (edge: NetworkEdge) => string,
) => ({
  type: 'FeatureCollection',
  relationshipType,
  features: [
    ...nodes.map((node) => ({
      type: 'Feature',
      id: node.id,
      geometry: { type: 'Point', coordinates: node.coordinates },
      properties: {
        element: 'node',
        id: node.id,
        name: node.name,
        kind: node.kind || 'place',
        count: node.count,
        connectionCount: node.connectionCount,
        plotCount: node.plotCount,
        dominantTheme: node.dominantTheme,
        color: node.color,
        legendIds: node.legendIds.join(','),
      },
    })),
    ...edges.map((edge) => ({
      type: 'Feature',
      id: edge.id,
      geometry: { type: 'LineString', coordinates: edge.coordinates },
      properties: {
        element: 'edge',
        id: edge.id,
        color: edgeColor(edge),
        fromId: edge.fromId,
        toId: edge.toId,
        count: edge.count || 0,
        legendIds: (edge.legendIds || []).join(','),
        sharedCount: edge.sharedCount,
        strongest: JSON.stringify(edge.strongest),
      },
    })),
  ],
});

const xml = (value: unknown) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// The network as GraphML, for Gephi and similar programs.
export const networkGraphml = (
  graph: { nodes: NetworkNode[]; edges: Omit<NetworkEdge, 'strength'>[] },
  relationshipType: string,
) => {
  const relationshipField = relationshipType === 'collectors' ? 'collectors' : 'themes';
  return `<?xml version="1.0" encoding="UTF-8"?><graphml xmlns="http://graphml.graphdrawing.org/xmlns"><key id="relationship" for="graph" attr.name="relationship_type" attr.type="string"/><key id="shared_ids" for="edge" attr.name="shared_metadata_ids" attr.type="string"/><key id="connections" for="node" attr.name="connection_count" attr.type="int"/><key id="name" for="node" attr.name="name" attr.type="string"/><key id="latitude" for="node" attr.name="latitude" attr.type="double"/><key id="longitude" for="node" attr.name="longitude" attr.type="double"/><key id="records" for="node" attr.name="record_count" attr.type="int"/><key id="theme" for="node" attr.name="dominant_theme" attr.type="string"/><key id="themes" for="node" attr.name="theme_count" attr.type="int"/><key id="kind" for="node" attr.name="entity_type" attr.type="string"/><key id="weight" for="edge" attr.name="record_count" attr.type="int"/><key id="ids" for="all" attr.name="legend_ids" attr.type="string"/><key id="shared" for="edge" attr.name="shared_${relationshipField}" attr.type="int"/><key id="strongest" for="edge" attr.name="strongest_shared_${relationshipField}" attr.type="string"/><graph id="teikas" edgedefault="undirected"><data key="relationship">${xml(relationshipType)}</data>${graph.nodes.map((node) => `<node id="${xml(node.id)}"><data key="name">${xml(node.name)}</data><data key="latitude">${node.coordinates[1]}</data><data key="longitude">${node.coordinates[0]}</data><data key="records">${node.count}</data><data key="connections">${node.connectionCount}</data><data key="theme">${xml(node.dominantTheme)}</data><data key="themes">${node.plotCount}</data><data key="kind">${xml(node.kind || 'place')}</data><data key="ids">${xml(node.legendIds.join(','))}</data></node>`).join('')}${graph.edges.map((edge) => `<edge id="${xml(edge.id)}" source="${xml(edge.fromId)}" target="${xml(edge.toId)}"><data key="weight">${edge.count || 0}</data><data key="ids">${xml((edge.legendIds || []).join(','))}</data><data key="shared">${edge.sharedCount}</data><data key="shared_ids">${xml(edge.strongest.map((item: { key?: string; plot: string }) => item.key || item.plot).join(','))}</data><data key="strongest">${xml(edge.strongest.map((item: { plot: string }) => item.plot).join(' · '))}</data></edge>`).join('')}</graph></graphml>`;
};
