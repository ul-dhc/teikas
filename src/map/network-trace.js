// Map page, network view: the animation that draws the connection lines of the selected place.

// Longitude/latitude to Web Mercator and back, so a line grows evenly on screen.
const project = ([x, latitude]) => [
  x,
  (Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) * 180) / Math.PI,
];
const unproject = ([x, y]) => [
  x,
  ((2 * Math.atan(Math.exp((y * Math.PI) / 180)) - Math.PI / 2) * 180) / Math.PI,
];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Gives every line of the place `focusId` its start time and duration. The lines are drawn from the
// place outwards, all at once; longer lines take longer (1 to 2 seconds). A line between two
// places at the same point has no length and is not drawn.
/** @param {any[]} edges @param {string} focusId */
export function networkTracePlan(edges, focusId) {
  const steps = edges
    .filter((edge) => edge.fromId === focusId || edge.toId === focusId)
    .map((edge) => ({
      edge,
      coordinates: edge.fromId === focusId ? edge.coordinates : [...edge.coordinates].reverse(),
    }))
    .map((step) => {
      const projected = step.coordinates.map(project),
        cumulative = [0];
      for (let i = 1; i < projected.length; i++)
        cumulative.push(cumulative[i - 1] + distance(projected[i - 1], projected[i]));
      return { ...step, projected, cumulative, length: cumulative[cumulative.length - 1] };
    })
    .filter((step) => step.length > 0);
  const longest = Math.max(0, ...steps.map((step) => step.length));
  return steps.map((step) => ({
    ...step,
    start: 0,
    duration: 1000 + (1000 * step.length) / longest,
  }));
}

// The part of one line that is visible when `progress` (0 to 1) of it has been drawn.
export function partialTraceCoordinates(step, progress) {
  if (progress >= 1) return step.coordinates;
  const target = Math.max(0, progress) * step.length,
    coordinates = [step.coordinates[0]];
  for (let i = 1; i < step.projected.length; i++) {
    if (step.cumulative[i] < target) {
      coordinates.push(step.coordinates[i]);
      continue;
    }
    const span = step.cumulative[i] - step.cumulative[i - 1];
    const t = span ? (target - step.cumulative[i - 1]) / span : 0;
    const from = step.projected[i - 1],
      to = step.projected[i];
    coordinates.push(unproject([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]));
    return coordinates;
  }
  return step.coordinates;
}

// Plays the plan of a place. Only growing geometry is sent to the small overlay source; completed
// edges use the base map.
export function createNetworkTrace({
  render,
  complete,
  finish = () => {},
  requestFrame = requestAnimationFrame,
  cancelFrame = cancelAnimationFrame,
}) {
  let steps = [],
    elapsed = 0,
    lastTime = null,
    lastPaint = null,
    frame = 0,
    running = false,
    finished = false;
  let completed = new Set();
  const tick = (time) => {
    frame = 0;
    if (!running || !steps.length || finished) return;
    if (lastTime !== null) elapsed += Math.max(0, time - lastTime);
    lastTime = time;
    const end = steps[steps.length - 1].end;
    if (lastPaint === null || time - lastPaint >= 32 || elapsed >= end) {
      const active = [];
      for (const step of steps) {
        const t = Math.min(1, Math.max(0, (elapsed - step.start) / step.duration));
        if (t === 1) {
          if (!completed.has(step.edge.id)) {
            completed.add(step.edge.id);
            complete(step);
          }
        } else if (elapsed >= step.start) {
          const eased = t * t * (3 - 2 * t);
          active.push({ edge: step.edge, coordinates: partialTraceCoordinates(step, eased) });
        }
      }
      render(active);
      lastPaint = time;
    }
    if (elapsed < end) frame = requestFrame(tick);
    else {
      running = false;
      finished = true;
      finish();
    }
  };
  const pause = () => {
    running = false;
    if (frame) cancelFrame(frame);
    frame = 0;
    lastTime = null;
  };
  return {
    /** @param {any[]} edges @param {string} focusId */
    reset(edges, focusId) {
      pause();
      steps = networkTracePlan(edges, focusId).map((step) => ({
        ...step,
        end: step.start + step.duration,
      }));
      // Focused strokes start together, so the longest duration determines the end.
      steps.sort((a, b) => a.end - b.end);
      elapsed = 0;
      lastPaint = null;
      completed = new Set();
      finished = false;
    },
    pause,
    resume() {
      if (running || finished) return;
      // Nothing to draw (a place with no connections, or only connections between places at the
      // same point): the animation is over at once, so that the button does not stay on "pause".
      if (!steps.length) {
        finished = true;
        finish();
        return;
      }
      running = true;
      lastTime = null;
      frame = requestFrame(tick);
    },
  };
}
