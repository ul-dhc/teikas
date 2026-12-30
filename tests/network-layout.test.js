import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  layoutNetwork,
  nodeRadius,
  cameraPoint,
  pinchCamera,
  echoDistances,
  scatterNetwork,
  forceSettings,
  nearestEdge,
} from '../src/network/network-layout.js';
import { relationshipSelection } from '../src/network/network-data.js';
const graph = {
  nodes: [
    { id: 'a', field: 'county', value: 'A', count: 2 },
    { id: 'b', field: 'typeId', value: 'B', count: 2 },
    { id: 'c', field: 'topic', value: 'C', count: 2 },
  ],
  edges: [
    { source: 'a', target: 'b', recordIds: ['1', '2'] },
    { source: 'b', target: 'c', recordIds: ['1', '2'] },
  ],
};
test('NSRD hierarchical rows preserve every selected category and weighted degree', () => {
  const nodes = layoutNetwork(graph, 'hierarchical', ['county', 'typeId', 'topic']);
  assert.deepEqual(
    nodes.map((n) => [n.x, n.y, n.degree]),
    [
      [450, 110, 2],
      [450, 310, 4],
      [450, 510, 2],
    ],
  );
  assert.equal(graph.nodes[0].x, undefined);
});
test('NSRD bipartite camera fits fixed columns into the same viewport', () => {
  const nodes = layoutNetwork(
    { ...graph, nodes: graph.nodes.slice(0, 2), edges: graph.edges.slice(0, 1) },
    'bipartite',
    ['county', 'typeId'],
  );
  assert.deepEqual(
    nodes.map((n) => [n.x, n.y]),
    [
      [230, 285],
      [670, 285],
    ],
  );
  assert.deepEqual(cameraPoint({ x: 450, y: 285 }, 2, { x: 0, y: 0 }), { x: 450, y: 285 });
});
test('two-finger zoom preserves the point under the gesture and supports simultaneous pan', () => {
  const start = { zoom: 1, pan: { x: 20, y: 10 }, midpoint: { x: 600, y: 350 }, distance: 100 };
  const point = { x: 580, y: 340 },
    next = pinchCamera(start, { x: 620, y: 360 }, 200);
  assert.deepEqual(cameraPoint(point, next.zoom, next.pan), { x: 620, y: 360 });
  assert.equal(pinchCamera(start, { x: 600, y: 350 }, 10000).zoom, 8);
  assert.equal(pinchCamera(start, { x: 600, y: 350 }, 1).zoom, 0.35);
});
test('echo propagates through connections rather than category membership', () => {
  assert.deepEqual(
    [...echoDistances(graph, ['a'])],
    [
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ],
  );
});
test('multiple metadata selection distinguishes union, intersection and a valid empty intersection', () => {
  const rows = [
    { id: '1', county: 'A', typeId: 'X' },
    { id: '2', county: 'A', typeId: 'Y' },
    { id: '3', county: 'B', typeId: 'X' },
  ];
  const selection = {
    kind: 'nodes',
    nodes: [
      { field: 'county', value: 'A' },
      { field: 'typeId', value: 'X' },
    ],
    logic: 'any',
  };
  assert.deepEqual(
    relationshipSelection(rows, selection).map((r) => r.id),
    ['1', '2', '3'],
  );
  selection.logic = 'all';
  assert.deepEqual(
    relationshipSelection(rows, selection).map((r) => r.id),
    ['1'],
  );
  selection.nodes = [
    { field: 'county', value: 'A' },
    { field: 'county', value: 'B' },
  ];
  assert.deepEqual(relationshipSelection(rows, selection), []);
});

test('spreading structured layouts keeps category rows and columns intact', () => {
  for (const layout of ['bipartite', 'hierarchical']) {
    const nodes = [
      { id: 'a', field: 'county', x: 230, y: 100, degree: 4 },
      { id: 'b', field: 'county', x: 230, y: 110, degree: 4 },
      { id: 'c', field: 'topic', x: 670, y: 100, degree: 4 },
    ];
    const current = new Map(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    const spread = scatterNetwork(
      { nodes, edges: [{ source: 'a', target: 'c' }] },
      current,
      layout,
      1,
    );
    for (const node of nodes)
      assert.equal(
        spread.get(node.id)[layout === 'bipartite' ? 'x' : 'y'],
        node[layout === 'bipartite' ? 'x' : 'y'],
      );
    assert.ok(nodes.some((n) => spread.get(n.id).x !== n.x || spread.get(n.id).y !== n.y));
  }
});

test('uniform radii are equal while connection sizes preserve differences in an isolated category', () => {
  const small = { degree: 0, connectionShare: 0.01 },
    large = { degree: 0, connectionShare: 1 };
  for (const layout of ['free', 'hierarchical', 'bipartite']) {
    assert.equal(nodeRadius(small, layout, 'uniform'), nodeRadius(large, layout, 'uniform'));
    assert.ok(nodeRadius(small, layout, 'connections') < nodeRadius(large, layout, 'connections'));
  }
});

test('the force layout is loose for a small graph and unchanged from 300 nodes on', () => {
  const original = { gapScale: 1, linkLength: 148, linkStrength: 0.00165, anchorStrength: 0.0025 };
  assert.deepEqual(forceSettings(300), original);
  assert.deepEqual(forceSettings(1474), original);
  const small = forceSettings(40),
    middle = forceSettings(170);
  assert.equal(small.gapScale, 2.2);
  assert.equal(small.linkLength, 260);
  // Between 40 and 300 nodes each value moves steadily from the loose to the original setting.
  assert.ok(middle.gapScale > original.gapScale && middle.gapScale < small.gapScale);
  assert.ok(middle.linkLength > original.linkLength && middle.linkLength < small.linkLength);
  assert.ok(
    middle.linkStrength < original.linkStrength && middle.linkStrength > small.linkStrength,
  );
  assert.deepEqual(forceSettings(5), small);
});

test('spreading nodes keeps the gaps of the size mode that is drawn, with a grid or without', () => {
  const nodes = [
    { id: 'a', field: 'county', degree: 400, connectionShare: 0 },
    { id: 'b', field: 'county', degree: 400, connectionShare: 0 },
  ];
  const current = new Map([
    ['a', { x: 450, y: 285 }],
    ['b', { x: 456, y: 285 }],
  ]);
  const gap = (sizeMode) => {
    const spread = scatterNetwork({ nodes, edges: [] }, current, 'free', 1, sizeMode);
    return Math.hypot(spread.get('a').x - spread.get('b').x, spread.get('a').y - spread.get('b').y);
  };
  // Drawn small (6 + 6 + 9) the nodes need less room than the degree formula (27 + 27 + 9) says.
  assert.ok(gap('connections') < gap('degree') - 10);
  assert.ok(gap('connections') >= 21 - 1e-9);
  // Far apart nodes never meet in a grid cell, and stay where the scaling puts them.
  const far = [
    { id: 'p', field: 'county', degree: 1, connectionShare: 0 },
    { id: 'q', field: 'county', degree: 1, connectionShare: 0 },
  ];
  const moved = scatterNetwork(
    { nodes: far, edges: [] },
    new Map([
      ['p', { x: 100, y: 100 }],
      ['q', { x: 800, y: 500 }],
    ]),
    'free',
    1,
    'uniform',
  );
  assert.ok(
    Math.hypot(moved.get('p').x - moved.get('q').x, moved.get('p').y - moved.get('q').y) > 700,
  );
});

test('the nearest link is the one within the limit, measured to the line segment', () => {
  const at = { a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, c: { x: 0, y: 10 } };
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'a', target: 'c' },
  ];
  const position = (id) => at[id];
  assert.equal(nearestEdge(edges, position, { x: 5, y: 1 }, 3), 0);
  assert.equal(nearestEdge(edges, position, { x: 1, y: 5 }, 3), 1);
  // Beyond the end of the segment the distance is to its end point, not to the line.
  assert.equal(nearestEdge(edges, position, { x: 14, y: 0 }, 3), -1);
  assert.equal(nearestEdge(edges, position, { x: 5, y: 5 }, 3), -1);
  assert.equal(nearestEdge([], position, { x: 0, y: 0 }, 3), -1);
});
