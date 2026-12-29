import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flattenTypes, selectionLink, UNKNOWN } from '../src/network/statistics.js';
import { selectionLink as overviewLink } from '../src/ml-index/statistics.js';
import { decodeSelection, readSelection } from '../src/lib/selection.js';
import {
  buildRelationships,
  buildFreeNetwork,
  relationshipSelection,
  nodeConnectionSizes,
  nodeId,
  nodeLimits,
  defaultNodeLimit,
  defaultFreeFields,
  selectionNodeIds,
} from '../src/network/network-data.js';
import { layoutNetwork, nodeRadius } from '../src/network/network-layout.js';
const html = readFileSync(new URL('../build/dati/index.html', import.meta.url), 'utf8');
const payload = JSON.parse(html.match(/<script[^>]*id="ml-data"[^>]*>([\s\S]*?)<\/script>/)[1]);
const rows = flattenTypes(payload.types);
const legends = JSON.parse(
  readFileSync(new URL('../teikas_json/legends.json', import.meta.url), 'utf8'),
);
test('adapter represents each Teikas record once, retaining exact person/place identities and German text', () => {
  assert.equal(rows.length, legends.length);
  assert.equal(new Set(rows.map((r) => r.id)).size, legends.length);
  const byId = new Map(legends.map((r) => [r.id, r]));
  for (const row of rows) {
    const original = byId.get(row.id);
    assert.equal(row.county, original.placeId || '');
    if (row.collector) assert.equal(row.collector, original.collectorId);
    if (row.narrator) assert.equal(row.narrator, original.narratorId);
    assert.equal(row.titleDe, original.title.de || '');
    assert.equal(row.topic, original.volume);
    assert.equal(row.typeLv, original.chapter.lv || 'Nav norādīts');
  }
});
test('all categories and exact edge selections survive the port', () => {
  for (const [left, right] of [
    ['county', 'typeId'],
    ['collector', 'narrator'],
    ['place', 'topic'],
  ]) {
    const graph = buildRelationships(rows, left, right, 10000),
      lookup = new Map(graph.nodes.map((n) => [n.id, n]));
    assert.equal(graph.represented, legends.length);
    assert.equal(
      graph.edges.reduce((sum, e) => sum + e.recordIds.length, 0),
      legends.length,
    );
    for (const e of graph.edges) {
      const a = lookup.get(e.source),
        b = lookup.get(e.target);
      assert.deepEqual(
        relationshipSelection(rows, {
          kind: 'edge',
          left,
          right,
          leftValue: a.value,
          rightValue: b.value,
        }).map((r) => r.id),
        e.recordIds,
      );
    }
  }
  const graph = buildFreeNetwork(rows);
  assert.equal(graph.represented, legends.length);
  assert.equal(
    graph.edges.reduce((sum, e) => sum + e.recordIds.length, 0),
    legends.length * 6,
  );
  assert.ok(
    buildRelationships(rows, 'collector', 'narrator', 10000).nodes.some((n) => n.value === UNKNOWN),
  );
});
test('node limit, source categories and explorer URLs preserve exact selection', () => {
  const graph = buildRelationships(rows, 'collector', 'typeId', 12);
  assert.ok(graph.nodes.length <= 24);
  assert.ok(graph.represented < rows.length);
  assert.equal(graph.represented, new Set(graph.edges.flatMap((e) => e.recordIds)).size);
  const graphAll = buildFreeNetwork(rows, [
    'county',
    'collector',
    'narrator',
    'typeId',
    'topic',
    'place',
  ]);
  assert.equal(
    graphAll.edges.reduce((sum, e) => sum + e.recordIds.length, 0),
    legends.length * 15,
  );
  const selection = rows.filter((r) => r.county === 'place-0001');
  const link = new URL(selectionLink('/teikas/', selection), 'http://localhost');
  assert.equal(link.pathname, '/teikas/teksti/');
  assert.deepEqual(
    decodeSelection(readSelection(link), rows).sort(),
    selection.map((r) => r.id).sort(),
  );
});

test('text links from the network use the compact selection codec', () => {
  for (const selection of [
    rows,
    rows.filter((r) => r.topic === '13'),
    rows.filter((r) => r.collector === rows.find((r) => r.collector).collector),
  ]) {
    const link = selectionLink('/teikas/', selection);
    assert.equal(link, overviewLink('/teikas/', selection));
    assert.deepEqual(
      decodeSelection(readSelection(new URL(link, 'http://localhost')), rows).sort(),
      selection.map((r) => r.id).sort(),
    );
  }
  assert.ok(selectionLink('/teikas/', rows).length < 8000);
});
test('every page script builds selection links with the shared helper', () => {
  for (const file of [
    'src/network/statistics.js',
    'src/ml-index/statistics.js',
    'src/pages/teksti/index.astro',
    'src/scripts/legend-exploration.ts',
    'src/map/main.ts',
  ]) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.deepEqual(
      source.match(
        /selection=\$\{|\bselection['"]?\s*[:,][^;}]{0,80}(?:\.join\(|encodeSelection)/g,
      ),
      null,
      file,
    );
  }
});

test('single-category sizes use distinct connections to hidden metadata, not visible degree or duplicate records', () => {
  const sample = [
    { id: '1', collector: 'A', county: 'X', narrator: 'N', typeId: 'T', topic: 'V', place: 'S' },
    { id: '2', collector: 'A', county: 'Y', narrator: 'N', typeId: 'T', topic: 'V', place: 'S' },
    { id: '3', collector: 'B', county: 'X', narrator: 'N', typeId: 'T', topic: 'V', place: 'S' },
  ];
  const visible = buildFreeNetwork(sample, ['collector']);
  assert.equal(visible.edges.length, 0);
  const sizes = nodeConnectionSizes(sample),
    a = sizes.get(nodeId('collector', 'A')),
    b = sizes.get(nodeId('collector', 'B'));
  assert.equal(a.connectionCount, 6);
  assert.equal(b.connectionCount, 5);
  assert.ok(a.connectionShare > b.connectionShare);
  const repeated = nodeConnectionSizes([...sample, { ...sample[0], id: '4' }]);
  assert.deepEqual(repeated.get(nodeId('collector', 'A')), a);
});

test('the network starts with a small set: the most frequent nodes of each category', () => {
  assert.equal(defaultNodeLimit, nodeLimits[0]);
  const all = buildFreeNetwork(rows),
    start = buildFreeNetwork(rows, defaultFreeFields, defaultNodeLimit);
  // Every category keeps at most `limit` nodes, and the kept ones are the most frequent.
  for (const field of defaultFreeFields) {
    const kept = start.nodes.filter((n) => n.field === field),
      dropped = all.nodes.filter((n) => n.field === field && !kept.some((k) => k.id === n.id));
    assert.ok(kept.length <= defaultNodeLimit, field);
    for (const node of dropped)
      assert.ok(
        kept.every((k) => k.count >= node.count),
        `${field}: ${node.id} is more frequent than a kept node`,
      );
  }
  assert.equal(start.totalNodes, all.nodes.length);
  assert.ok(start.nodes.length < start.totalNodes);
  // Links join shown nodes only, and the coverage counts the tales on those links.
  const shown = new Set(start.nodes.map((n) => n.id));
  assert.ok(start.edges.length > 0);
  assert.ok(start.edges.every((e) => shown.has(e.source) && shown.has(e.target)));
  assert.equal(start.represented, new Set(start.edges.flatMap((e) => e.recordIds)).size);
});

test('every node limit step shows more, and the last one is the complete network', () => {
  const sizes = nodeLimits.map((limit) => buildFreeNetwork(rows, defaultFreeFields, limit));
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(sizes[i].nodes.length > sizes[i - 1].nodes.length, `step ${nodeLimits[i]}`);
    const before = new Set(sizes[i - 1].nodes.map((n) => n.id));
    assert.ok(
      [...before].every((id) => sizes[i].nodes.some((n) => n.id === id)),
      'a larger limit never drops a node',
    );
  }
  const all = buildFreeNetwork(rows, defaultFreeFields);
  const last = sizes.at(-1);
  assert.equal(last.nodes.length, last.totalNodes);
  assert.equal(last.nodes.length, all.nodes.length);
  assert.equal(last.edges.length, all.edges.length);
  assert.equal(last.represented, rows.length);
});

test('nodes of the selection stay on the screen when the node limit hides them', () => {
  const all = buildFreeNetwork(rows),
    start = buildFreeNetwork(rows, defaultFreeFields, defaultNodeLimit);
  const rare = all.nodes
    .filter((n) => n.field === 'collector' && !start.nodes.some((s) => s.id === n.id))
    .at(-1);
  assert.ok(rare, 'there is a collector below the limit');
  const selection = { kind: 'node', field: rare.field, value: rare.value };
  assert.deepEqual([...selectionNodeIds(selection)], [rare.id]);
  const kept = buildFreeNetwork(
    rows,
    defaultFreeFields,
    defaultNodeLimit,
    selectionNodeIds(selection),
  );
  assert.ok(kept.nodes.some((n) => n.id === rare.id));
  assert.equal(kept.nodes.length, start.nodes.length + 1);
  assert.ok(kept.edges.some((e) => e.source === rare.id || e.target === rare.id));
  const pair = selectionNodeIds({
    kind: 'edge',
    left: 'county',
    leftValue: 'a',
    right: 'typeId',
    rightValue: 'b',
  });
  assert.deepEqual([...pair].sort(), [nodeId('county', 'a'), nodeId('typeId', 'b')].sort());
  const several = selectionNodeIds({
    kind: 'nodes',
    nodes: [
      { field: 'county', value: 'a' },
      { field: 'collector', value: 'c' },
    ],
  });
  assert.deepEqual([...several], [nodeId('county', 'a'), nodeId('collector', 'c')]);
  assert.equal(selectionNodeIds(null).size, 0);
  // The two-column layout pins the selection in the same way.
  const columns = buildRelationships(rows, 'collector', 'typeId', 12, selectionNodeIds(selection));
  assert.ok(columns.nodes.some((n) => n.id === rare.id));
});

test('a small network is spread out so that no two circles overlap', () => {
  const graph = buildFreeNetwork(rows, defaultFreeFields, defaultNodeLimit),
    nodes = layoutNetwork(graph, 'free', defaultFreeFields);
  assert.equal(nodes.length, graph.nodes.length);
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++)
      assert.ok(
        Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) >=
          nodeRadius(nodes[i], 'free') + nodeRadius(nodes[j], 'free'),
        `${nodes[i].id} overlaps ${nodes[j].id}`,
      );
});

test('a crowded network keeps the original force layout', () => {
  const graph = buildFreeNetwork(rows, defaultFreeFields),
    nodes = layoutNetwork(graph, 'free', defaultFreeFields),
    at = (index) => [
      nodes[index].id,
      ...[nodes[index].x, nodes[index].y].map((v) => +v.toFixed(2)),
    ];
  assert.deepEqual([0, 1, 2, 700, nodes.length - 1].map(at), [
    [nodeId('county', 'place-0062'), 505.31, 79.67],
    [nodeId('collector', 'collector-0803'), 758.18, 290.49],
    [nodeId('typeId', 'chapter:13:Dievs'), 596.76, 226.45],
    [nodeId('collector', 'collector-0812'), 773.4, 97.98],
    [nodeId('county', 'place-0390'), 546.2, 55.89],
  ]);
});

test('missing metadata does not set the scale of node sizes', () => {
  const sizes = nodeConnectionSizes(rows);
  for (const field of ['collector', 'narrator', 'place']) {
    const shares = [...sizes].filter(([id]) => JSON.parse(id)[0] === field);
    assert.equal(sizes.get(nodeId(field, UNKNOWN)).connectionShare, 0, field);
    assert.equal(Math.max(...shares.map(([, size]) => size.connectionShare)), 1, field);
  }
});
test('every copy-link button of the network and the overview has a handler', () => {
  const views = {
    network: ['network.ts', 'dashboard.ts', 'copy.ts'],
    'ml-index': ['dashboard.ts', 'dashboard-copy.ts'],
  };
  for (const [view, files] of Object.entries(views)) {
    const source = files
      .map((file) => readFileSync(new URL(`../src/${view}/${file}`, import.meta.url), 'utf8'))
      .join('');
    const buttons = [
      ...source.matchAll(/(?:<button[^>]*?\s|toolButton\(')(data-(?:copy|share)-stats)/g),
    ];
    assert.ok(buttons.length > 0, view);
    for (const [, name] of buttons)
      assert.ok(source.includes(`hasAttribute('${name}')`), `${view}: ${name}`);
  }
});
