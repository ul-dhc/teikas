/*
 * Loader of the data page (dati/). The page has two tabs that share nothing on screen:
 *   #network  -> network/   (the default)
 *   #overview -> ml-index/
 * Each tab loads only its own script and styles, so switching tabs reloads the page.
 * With ?legend=<id> both tabs show the view of that one tale (legend-exploration.ts).
 */
import { fragmentView, placeSelection, readSelection, watchSelection } from '../lib/selection.js';
import { createTranslator } from '../lib/ui-text';
// Keep the established Teikas overview and the full network explorer independent: each view
// uses its own style sets so one dashboard cannot override the other. The sets are in the
// page (dati/index.astro), switched off; useStyles switches on those of the view.
const view = fragmentView(location.hash) === 'overview' ? 'overview' : 'network';
watchSelection();
if (!location.hash) history.replaceState({}, '', location.pathname + location.search + '#network');
const data = JSON.parse(document.getElementById('ml-data')!.textContent!);
const overview = JSON.parse(document.getElementById('overview-data')!.textContent!);
// Address of the other tab that keeps the current filters. The two tabs name chapters
// and people differently, so the values are translated through a shared record.
function tabUrl(target: string) {
  const params = new URLSearchParams(location.search);
  if (params.has('legend'))
    return (
      location.pathname +
      '?' +
      new URLSearchParams({ legend: params.get('legend')! }) +
      '#' +
      target
    );
  if (target !== view) {
    const chapter = params.get('type');
    if (chapter) {
      const source = (view === 'network' ? data.types : overview.types).find(
        (type: any) => (view === 'network' ? type.code.replace(/\s/g, '') : type.id) === chapter,
      );
      const destination =
        source &&
        (target === 'network' ? data.types : overview.types).find((type: any) =>
          type.records.some((record: any) => record.id === source.records[0]?.id),
        );
      if (destination)
        params.set(
          'type',
          target === 'network' ? destination.code.replace(/\s/g, '') : destination.id,
        );
      else if (source) params.delete('type');
    }
    for (const field of ['county', 'collector', 'narrator']) {
      const value = params.get(field);
      if (!value) continue;
      const sourceRows = (view === 'network' ? data.types : overview.types).flatMap(
        (type: any) => type.records,
      );
      const source = sourceRows.find((record: any) => record[field] === value);
      const destination =
        source &&
        (target === 'network' ? data.types : overview.types)
          .flatMap((type: any) => type.records)
          .find((record: any) => record.id === source.id);
      const mapped = destination?.[field];
      if (mapped) params.set(field, mapped);
    }
  }
  params.delete('selection');
  return placeSelection(
    location.pathname + (params.size ? '?' + params : '') + '#' + target,
    readSelection(location),
  );
}
// Reload only when switching renderers; ordinary filter changes stay interactive.
document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-data-view]');
    if (
      !link ||
      (event as MouseEvent).metaKey ||
      (event as MouseEvent).ctrlKey ||
      (event as MouseEvent).shiftKey ||
      (event as MouseEvent).altKey
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const target = link.dataset.dataView!;
    if (target !== view) {
      history.pushState({}, '', tabUrl(target));
      location.reload();
    }
  },
  true,
);
const reloadView = () => {
  if ((fragmentView(location.hash) === 'overview' ? 'overview' : 'network') !== view)
    location.reload();
};
window.addEventListener('popstate', reloadView);
window.addEventListener('hashchange', reloadView);
const updateTabs = () => {
  document.querySelectorAll<HTMLAnchorElement>('.data-overview-tabs a').forEach((link) => {
    link.setAttribute('aria-current', link.dataset.dataView === view ? 'page' : 'false');
    link.href = tabUrl(link.dataset.dataView!);
  });
  const lang = document.documentElement.dataset.uiLang;
  document.querySelector('[data-overview-tab]')!.textContent =
    lang === 'de' ? 'Übersicht' : lang === 'en' ? 'Overview' : 'Pārskats';
  document.querySelector('[data-network-tab]')!.textContent =
    lang === 'de' ? 'Netzwerk' : lang === 'en' ? 'Network' : 'Tīkls';
};
updateTabs();
window.addEventListener('ui-language-change', updateTabs);
function useStyles(mode: 'network' | 'overview' | 'legend') {
  document.querySelectorAll<HTMLStyleElement>('style[data-data-modes]').forEach((style) => {
    style.media = style.dataset.dataModes!.split(' ').includes(mode) ? 'all' : 'not all';
  });
}
// Switches on the styles and loads the script of the chosen tab. The page has already switched
// on a first guess (see its inline script); this decides for good, because whether
// ?legend= names a real text is known only once the data has been read.
async function start() {
  const legendId = new URLSearchParams(location.search).get('legend');
  if (
    legendId &&
    data.types.some((type: any) => type.records.some((record: any) => record.id === legendId))
  ) {
    useStyles('legend');
    const { renderLegendExploration } = await import('./legend-exploration');
    renderLegendExploration(data, legendId, view);
    return;
  }
  useStyles(view);
  if (view === 'network') {
    await import('../network/main');
  } else {
    document.querySelector<HTMLElement>('.data-overview-tabs')!.hidden = false;
    await import('../ml-index/data-main');
  }
}
// Without this the page would stay empty when a file does not arrive or a view fails.
start().catch((error) => {
  console.error(error);
  const root = document.getElementById('ml-dashboard-content')!;
  const show = () => {
    const message = document.createElement('p');
    message.className = 'empty';
    message.setAttribute('role', 'alert');
    message.textContent = createTranslator()('adminStats.unavailable');
    root.replaceChildren(message);
  };
  show();
  window.addEventListener('ui-language-change', show);
});
