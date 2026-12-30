import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNetworkTrace,
  networkTracePlan,
  partialTraceCoordinates,
} from '../src/map/network-trace.js';

const edge = (id, fromId, toId, sharedCount) => ({
  id,
  fromId,
  toId,
  sharedCount,
  coordinates: [
    [Number(fromId), 0],
    [Number(toId), 1],
  ],
});
const edges = [
  edge('a', '1', '2', 10),
  edge('b', '3', '2', 8),
  edge('c', '1', '3', 2),
  edge('d', '4', '5', 1),
];

function harness() {
  let callback,
    time = 0,
    active = [],
    finished = 0;
  const completed = [];
  const trace = createNetworkTrace({
    render: (value) => (active = value),
    complete: (step) => completed.push(step.edge.id),
    finish: () => finished++,
    requestFrame: (fn) => {
      callback = fn;
      return 1;
    },
    cancelFrame: () => {
      callback = null;
    },
  });
  const tick = (delta = 16) => {
    time += delta;
    const fn = callback;
    callback = null;
    fn?.(time);
  };
  return {
    trace,
    tick,
    completed,
    get active() {
      return active;
    },
    get finished() {
      return finished;
    },
    get scheduled() {
      return Boolean(callback);
    },
  };
}

test('every connection of a place is drawn within two seconds, whatever the count or dropped frames', () => {
  for (const count of [4, 1000]) {
    const graph = Array.from({ length: count }, (_, i) => edge(String(i), '0', String(i + 1), 1));
    const h = harness();
    h.trace.reset(graph, '0');
    h.trace.resume();
    h.tick(0);
    h.tick(1000);
    assert.ok(h.completed.length < count);
    assert.ok(h.active.length);
    h.tick(1000);
    assert.equal(h.completed.length, count);
    assert.equal(h.finished, 1);
    assert.equal(h.active.length, 0);
    assert.equal(h.scheduled, false);
    h.trace.resume();
    h.tick();
    assert.equal(h.finished, 1);
  }
});

test('a connection between places at the same point has no length and is not drawn', () => {
  const coincident = {
    ...edge('same-point', '9', '10', 100),
    coordinates: [
      [25, 57],
      [25, 57],
    ],
  };
  assert.deepEqual(
    networkTracePlan([coincident, edge('short', '9', '11', 1)], '9').map((step) => step.edge.id),
    ['short'],
  );
});

test('selected-node strokes start at that node and finish together in one to two seconds according to distance', () => {
  const graph = [
    edge('short', '1', '2', 1),
    {
      ...edge('long', '8', '1', 1),
      coordinates: [
        [8, 1],
        [1, 0],
      ],
    },
    edge('unrelated', '3', '4', 1),
  ];
  const plan = networkTracePlan(graph, '1');
  assert.equal(plan.length, 2);
  assert.ok(plan[0].duration >= 1000 && plan[0].duration < plan[1].duration);
  assert.equal(plan[1].duration, 2000);
  for (const step of plan) {
    assert.equal(step.start, 0);
    assert.deepEqual(step.coordinates[0], [1, 0]);
  }
  const h = harness();
  h.trace.reset(graph, '1');
  h.trace.resume();
  h.tick(0);
  h.tick(2000);
  assert.deepEqual(new Set(h.completed), new Set(['short', 'long']));
  assert.equal(h.finished, 1);
});

test('partial geometry follows the actual projected path and retains its endpoints', () => {
  const [step] = networkTracePlan(
    [
      {
        ...edge('path', '1', '2', 1),
        coordinates: [
          [24, 56],
          [25, 57],
          [26, 57],
        ],
      },
    ],
    '1',
  );
  const partial = partialTraceCoordinates(step, 0.7);
  assert.deepEqual(partial[0], [24, 56]);
  assert.ok(partial.at(-1)[0] < 26);
  assert.deepEqual(partialTraceCoordinates(step, 1), step.coordinates);
});

test('pause freezes the geometry and resumes without counting time in a hidden tab', () => {
  const h = harness();
  h.trace.reset(edges, '1');
  h.trace.resume();
  h.tick(0);
  h.tick(400);
  const before = structuredClone(h.active);
  h.trace.pause();
  assert.equal(h.scheduled, false);
  h.tick(60000);
  h.trace.resume();
  h.tick(0);
  assert.deepEqual(h.active, before);
  h.tick(2000);
  assert.deepEqual(new Set(h.completed), new Set(['a', 'c']));
  assert.equal(h.finished, 1);
});

test('replacing a filtered graph cancels old strokes and an empty graph schedules no animation', () => {
  const h = harness();
  h.trace.reset(edges, '1');
  h.trace.resume();
  h.tick(0);
  h.tick(400);
  h.trace.reset([edges[3]], '4');
  h.trace.resume();
  h.tick(0);
  h.tick(2000);
  assert.deepEqual(h.completed, ['d']);
  const finishedBefore = h.finished;
  h.trace.reset([], '4');
  h.trace.resume();
  assert.equal(h.scheduled, false);
  // The animation is over at once, so that the button of the page leaves "pause".
  assert.equal(h.finished, finishedBefore + 1);
  h.trace.resume();
  assert.equal(h.finished, finishedBefore + 1, 'the end is reported once for one plan');
});
