import { AttributionControl, type Map as MapLibreMap } from 'maplibre-gl';

// Map page: the "i" button that opens the sources of the map ("OpenFreeMap © OpenMapTiles
// Data from OpenStreetMap", "© OpenStreetMap contributors").
//
// MapLibre shows these sources open when they first appear and closes them only when the map is
// dragged. On a phone the open text lies over the place names of the map, so there they start
// closed and the "i" button opens them. On wider maps nothing changes.
export function addSourcesControl(map: MapLibreMap, page: ParentNode) {
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  const sources = page.querySelector('.maplibregl-ctrl-attrib');
  if (!sources) return;
  // MapLibre opens the sources (the class maplibregl-compact-show) when their text first
  // appears, which is after the map has loaded its sources. So wait for that class, and then do
  // what MapLibre does when the map is dragged: take the class off. The "i" button was not
  // visible before this moment, so nobody can have opened the sources themselves yet.
  const watchClass = new MutationObserver(() => {
    if (!sources.classList.contains('maplibregl-compact-show')) return;
    watchClass.disconnect();
    // 640px is the width up to which MapLibre itself treats a map as small.
    if (map.getCanvasContainer().offsetWidth <= 640)
      sources.classList.remove('maplibregl-compact-show');
  });
  watchClass.observe(sources, { attributes: true, attributeFilter: ['class'] });
}
