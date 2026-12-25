// Where the map opens and where "Reset to Latvia" returns to: all of Latvia in view, framed by
// the border of the country. [west, south] and [east, north] in degrees.
// A few tales name places beyond the border (Pskov, St Petersburg). They are not in this view
// and are reached by moving the map.
export const latviaBounds: [[number, number], [number, number]] = [
  [20.97, 55.67],
  [28.24, 57.98],
];
