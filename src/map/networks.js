// Map page, network view: builds the network of places.
// A node is a recorded place. A line means that two places share something: the same
// theme (type 'plots') or the same collector ('collectors'). It does not mean travel.
//
// `context` brings what the records do not hold themselves:
//   placeCoordinates  place ID -> [longitude, latitude]. A node stands where its place stands on
//                     the map, whichever record of the place is the first to match the filter.
//   chapterOf         record -> { id, lv } of its chapter, or nothing. A theme is a chapter, told
//                     apart by its ID, since two chapters can share a title.
export function buildMetadataNetwork(type, features, { placeCoordinates, chapterOf }) {
  if (!['plots', 'collectors'].includes(type)) return { nodes: [], edges: [], recordCount: 0 };
  const places = new Map(),
    categories = new Map(),
    labels = new Map();
  for (const feature of features) {
    const record = feature.properties,
      chapter = chapterOf(record),
      coordinates = placeCoordinates.get(record.placeId) || feature.geometry?.coordinates;
    const relationship = type === 'collectors' ? record.collectorId?.trim() : chapter?.id;
    if (!record.placeId || !relationship || !coordinates?.every(Number.isFinite)) continue;
    labels.set(
      relationship,
      type === 'collectors' ? record.collector?.trim() || relationship : chapter.lv,
    );
    const id = `place:${record.placeId}`;
    let place = places.get(id);
    if (!place) {
      place = {
        id,
        kind: 'place',
        name: record.placeName,
        coordinates: [...coordinates],
        ids: new Set(),
        themes: new Map(),
        collectors: new Map(),
      };
      places.set(id, place);
    }
    if (place.ids.has(record.id)) continue;
    place.ids.add(record.id);
    if (chapter) {
      const theme = place.themes.get(chapter.id) || { label: chapter.lv, count: 0 };
      theme.count++;
      place.themes.set(chapter.id, theme);
    }
    if (record.collectorId) {
      const collector = place.collectors.get(record.collectorId) || {
        id: record.collectorId,
        name: record.collector || record.collectorId,
        count: 0,
      };
      collector.count++;
      place.collectors.set(record.collectorId, collector);
    }
    let category = categories.get(relationship);
    if (!category) {
      category = new Map();
      categories.set(relationship, category);
    }
    const ids = category.get(id) || [];
    ids.push(record.id);
    category.set(id, ids);
  }
  const edges = sharedEdges(categories, labels);
  // Degree counts every unique attached connection in the full filtered graph.
  const connections = new Map();
  for (const edge of edges.values()) {
    for (const id of [edge.fromId, edge.toId]) connections.set(id, (connections.get(id) || 0) + 1);
  }
  return {
    nodes: [...places.values()].map((place) => {
      /** @type {[string, number][]} */
      const themes = [...place.themes.values()]
        .map((theme) => [theme.label, theme.count])
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      return {
        id: place.id,
        kind: 'place',
        name: place.name,
        coordinates: place.coordinates,
        count: place.ids.size,
        connectionCount: connections.get(place.id) || 0,
        legendIds: [...place.ids],
        themes,
        plots: themes,
        plotCount: themes.length,
        dominantTheme: themes[0]?.[0] || '',
        collectors: [...place.collectors.values()].sort(
          (a, b) => b.count - a.count || a.id.localeCompare(b.id),
        ),
        illustrative: false,
        color: '',
      };
    }),
    edges: [...edges.values()].map((edge) => ({
      id: edge.id,
      fromId: edge.fromId,
      toId: edge.toId,
      count: edge.ids.size,
      legendIds: [...edge.ids],
      sharedCount: edge.shared.length,
      strongest: edge.shared.sort((a, b) => b.weight - a.weight || a.plot.localeCompare(b.plot)),
      coordinates: [places.get(edge.fromId).coordinates, places.get(edge.toId).coordinates],
    })),
    recordCount: new Set([...places.values()].flatMap((place) => [...place.ids])).size,
  };
}

// One edge for every two places that share something. `categories` maps what is shared (a theme or
// a collector) to the records of every place that has it.
function sharedEdges(categories, labels) {
  const edges = new Map();
  for (const [relationship, category] of categories) {
    const entries = [...category].sort((a, b) => a[0].localeCompare(b[0]));
    for (let i = 0; i < entries.length; i++)
      for (let j = i + 1; j < entries.length; j++) {
        const [fromId, fromRecords] = entries[i],
          [toId, toRecords] = entries[j],
          id = `${fromId}|${toId}`;
        let edge = edges.get(id);
        if (!edge) {
          edge = { id, fromId, toId, ids: new Set(), shared: [] };
          edges.set(id, edge);
        }
        fromRecords.forEach((id) => edge.ids.add(id));
        toRecords.forEach((id) => edge.ids.add(id));
        edge.shared.push({
          plot: labels.get(relationship),
          key: relationship,
          from: fromRecords.length,
          to: toRecords.length,
          weight: fromRecords.length + toRecords.length,
        });
      }
  }
  return edges;
}

// The lines of the "strongest only" overview: for every place about the strongest tenth
// of its lines. The full network and the exports are not changed.
export function strongestConnectionIds(edges) {
  const ranked = [...edges].sort(
    (a, b) => b.sharedCount - a.sharedCount || b.count - a.count || a.id.localeCompare(b.id),
  );
  const degrees = new Map(),
    used = new Map(),
    selected = new Set();
  for (const edge of edges) {
    for (const id of [edge.fromId, edge.toId]) degrees.set(id, (degrees.get(id) || 0) + 1);
  }
  for (const edge of ranked) {
    for (const id of [edge.fromId, edge.toId]) {
      const rank = used.get(id) || 0;
      if (rank < Math.ceil(degrees.get(id) * 0.1)) selected.add(edge.id);
      used.set(id, rank + 1);
    }
  }
  return selected;
}

// Index once per graph, rather than scanning every edge on each hover.
export function indexNetworkEdges(edges) {
  const adjacent = new Map();
  for (const edge of edges)
    for (const id of [edge.fromId, edge.toId]) {
      if (!adjacent.has(id)) adjacent.set(id, []);
      adjacent.get(id).push(edge);
    }
  return adjacent;
}

// Rendering carries only visible geometry and style data. The complete graph
// remains available separately for record selections, details and exports.
export function networkRenderCollection(edges, colorFor) {
  return {
    type: 'FeatureCollection',
    features: edges.map((edge) => ({
      type: 'Feature',
      id: edge.id,
      geometry: { type: 'LineString', coordinates: edge.coordinates },
      properties: {
        id: edge.id,
        fromId: edge.fromId,
        toId: edge.toId,
        color: colorFor(edge),
        strength: edge.strength,
      },
    })),
  };
}

// Which lines to draw now: all, or the overview, plus the lines of the focused place.
// With hideOthers only the focused place's lines remain.
export function visibleNetworkEdges(edges, overview, adjacent, focus, strongestOnly, hideOthers) {
  const incident = focus ? adjacent.get(focus) || [] : [];
  if (focus && hideOthers) return incident;
  if (!strongestOnly) return edges;
  const selected = new Map(overview.map((edge) => [edge.id, edge]));
  for (const edge of incident) selected.set(edge.id, edge);
  return [...selected.values()];
}
