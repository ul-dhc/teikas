// Network tab: turns tale records into nodes (values of a field) and links (two values
// that occur in the same tale). Every link keeps the ids of its tales.
import { UNKNOWN } from './statistics.js';
export const relationshipFields = ['county', 'collector', 'narrator', 'typeId', 'topic'];
export const nodeId = (field, value) => JSON.stringify([field, value]);
// How many values of each category the graph shows: the most frequent ones. The first view
// is small enough to read, and the user adds more step by step. 10000 stands for "all".
export const nodeLimits = [12, 24, 48, 100, 10000];
export const defaultNodeLimit = nodeLimits[0];
export const allNodes = nodeLimits[nodeLimits.length - 1];
// The ids of the nodes that a selection stands for. They stay in the graph even when they
// are not among the most frequent ones, so that a selection never points at a hidden node.
export function selectionNodeIds(selection) {
  if (!selection) return new Set();
  if (selection.kind === 'nodes')
    return new Set(selection.nodes.map((node) => nodeId(node.field, node.value)));
  if (selection.kind === 'node') return new Set([nodeId(selection.field, selection.value)]);
  return new Set([
    nodeId(selection.left, selection.leftValue),
    nodeId(selection.right, selection.rightValue),
  ]);
}
// Two columns: the `limit` most frequent values of the `left` and of the `right` category,
// and the tales that connect a shown pair. Nodes in `keep` (ids) are shown in any case.
export function buildRelationships(
  rows,
  left = 'county',
  right = 'typeId',
  limit = 24,
  keep = new Set(),
) {
  if (!freeFields.includes(left) || !freeFields.includes(right) || left === right)
    throw new Error('Choose two different metadata categories');
  const counts = (field) => {
    const map = new Map();
    for (const row of rows) {
      const value = row[field] || UNKNOWN;
      map.set(value, (map.get(value) || 0) + 1);
    }
    return [...map].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'no', { numeric: true }),
    );
  };
  const leftCounts = counts(left),
    rightCounts = counts(right);
  const isShown =
    (field) =>
    ([value], index) =>
      index < limit || keep.has(nodeId(field, value));
  const shownLeft = leftCounts.filter(isShown(left)),
    shownRight = rightCounts.filter(isShown(right));
  const included = new Set([
    ...shownLeft.map(([value]) => nodeId(left, value)),
    ...shownRight.map(([value]) => nodeId(right, value)),
  ]);
  const edges = new Map(),
    represented = new Set();
  for (const row of rows) {
    const source = nodeId(left, row[left] || UNKNOWN),
      target = nodeId(right, row[right] || UNKNOWN);
    if (!included.has(source) || !included.has(target)) continue;
    const id = JSON.stringify([source, target]);
    if (!edges.has(id)) edges.set(id, { id, source, target, recordIds: [] });
    edges.get(id).recordIds.push(row.id);
    represented.add(row.id);
  }
  const nodes = [
    ...shownLeft.map(([value, count]) => ({
      id: nodeId(left, value),
      field: left,
      value,
      count,
      side: 0,
    })),
    ...shownRight.map(([value, count]) => ({
      id: nodeId(right, value),
      field: right,
      value,
      count,
      side: 1,
    })),
  ];
  return {
    nodes,
    edges: [...edges.values()],
    represented: represented.size,
    totalNodes: leftCounts.length + rightCounts.length,
  };
}
export function buildHierarchy(rows, limit = 24) {
  const counts = new Map();
  for (const row of rows) counts.set(row.typeId, (counts.get(row.typeId) || 0) + 1);
  const types = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'no', { numeric: true }))
    .slice(0, limit);
  const included = new Set(types.map(([id]) => id)),
    shown = rows.filter((row) => included.has(row.typeId));
  const topics = new Map(),
    edges = new Map();
  const nodes = types.map(([value, count]) => ({
    id: nodeId('typeId', value),
    field: 'typeId',
    value,
    count,
    side: 1,
  }));
  for (const row of shown) {
    topics.set(row.topic, (topics.get(row.topic) || 0) + 1);
    const source = nodeId('topic', row.topic),
      target = nodeId('typeId', row.typeId),
      id = JSON.stringify([source, target]);
    if (!edges.has(id)) edges.set(id, { id, source, target, recordIds: [] });
    edges.get(id).recordIds.push(row.id);
  }
  nodes.unshift(
    ...[...topics].map(([value, count]) => ({
      id: nodeId('topic', value),
      field: 'topic',
      value,
      count,
      side: 0,
    })),
  );
  return {
    nodes,
    edges: [...edges.values()],
    represented: shown.length,
    totalNodes: counts.size + new Set(rows.map((row) => row.topic)).size,
  };
}
export function relationshipSelection(rows, selection) {
  if (!selection) return rows;
  if (selection.kind === 'nodes')
    return rows.filter((row) =>
      selection.logic === 'all'
        ? selection.nodes.every((node) => metadataValue(row, node.field) === node.value)
        : selection.nodes.some((node) => metadataValue(row, node.field) === node.value),
    );
  if (selection.kind === 'node')
    return rows.filter((row) => metadataValue(row, selection.field) === selection.value);
  return rows.filter(
    (row) =>
      metadataValue(row, selection.left) === selection.leftValue &&
      metadataValue(row, selection.right) === selection.rightValue,
  );
}

export const freeFields = [...relationshipFields, 'place'];
export const defaultFreeFields = ['county', 'collector', 'typeId', 'topic'];
const metadataValue = (row, field) =>
  field === 'translated'
    ? row.translated
      ? 'translated'
      : 'untranslated'
    : String(row[field] || UNKNOWN);
// Metadata nodes connect directly when they occur in the same legend record.
// Keep exact record IDs behind each weighted connection for text inspection.
// Of every field only the `limit` most frequent values become nodes (the ones that occur in
// most tales; equal counts keep the order of the tales), plus the nodes in `keep` (ids).
// `totalNodes` is the number of nodes without that limit; `represented` is the number of
// tales that have at least one drawn connection (with one field: at least one shown node).
export function buildFreeNetwork(
  rows,
  fields = defaultFreeFields,
  limit = allNodes,
  keep = new Set(),
) {
  const enabled = [...new Set(fields.filter((field) => freeFields.includes(field)))],
    nodes = new Map(),
    edges = new Map();
  for (const row of rows) {
    const ids = enabled.map((field, side) => {
      const value = metadataValue(row, field),
        id = nodeId(field, value);
      if (!nodes.has(id)) nodes.set(id, { id, field, value, count: 0, side: side + 1 });
      nodes.get(id).count++;
      return id;
    });
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const source = ids[i],
          target = ids[j],
          id = JSON.stringify([source, target]);
        if (!edges.has(id)) edges.set(id, { id, source, target, recordIds: [] });
        edges.get(id).recordIds.push(row.id);
      }
  }
  const shown = new Set();
  for (const field of enabled)
    [...nodes.values()]
      .filter((node) => node.field === field)
      .sort((a, b) => b.count - a.count)
      .forEach((node, index) => {
        if (index < limit || keep.has(node.id)) shown.add(node.id);
      });
  const shownNodes = [...nodes.values()].filter((node) => shown.has(node.id)),
    shownEdges = [...edges.values()].filter(
      (edge) => shown.has(edge.source) && shown.has(edge.target),
    );
  const represented =
    enabled.length > 1
      ? new Set(shownEdges.flatMap((edge) => edge.recordIds)).size
      : shownNodes.reduce((sum, node) => sum + node.count, 0);
  return {
    nodes: shownNodes,
    edges: shownEdges,
    represented,
    totalNodes: nodes.size,
  };
}

// How many different values each node is linked to, counted over all fields (also the
// hidden ones). The share is relative to the largest node of the same field. Missing metadata is
// not a person or a place: it has no share and does not set the scale for the others.
export function nodeConnectionSizes(rows) {
  const full = buildFreeNetwork(rows, freeFields),
    counts = new Map(),
    maximum = new Map();
  for (const edge of full.edges)
    for (const id of [edge.source, edge.target]) counts.set(id, (counts.get(id) || 0) + 1);
  for (const node of full.nodes)
    if (node.value !== UNKNOWN)
      maximum.set(node.field, Math.max(maximum.get(node.field) || 0, counts.get(node.id) || 0));
  return new Map(
    full.nodes.map((node) => [
      node.id,
      {
        connectionCount: counts.get(node.id) || 0,
        connectionShare:
          node.value === UNKNOWN ? 0 : (counts.get(node.id) || 0) / (maximum.get(node.field) || 1),
      },
    ]),
  );
}
