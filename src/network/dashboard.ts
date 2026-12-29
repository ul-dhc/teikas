/*
 * network/dashboard.ts: everything around the graph on dati/#network.
 *
 * network.ts draws the graph; this file
 *   - keeps the filters (volume, theme, place, collector, narrator, translation),
 *   - shows them as removable chips,
 *   - shows the panel with the texts of the selected tales,
 *   - exports the selected tales as CSV,
 *   - reads and writes all of this in the page address, so a view can be shared.
 *
 * Every change calls render(), which rebuilds the whole content from the current state.
 */
import { comparePersonNames } from '../lib/person-name-order.js';
import { placeSelection, scopeRecordsToSelection } from '../lib/selection.js';
import { readStoredTextMode } from '../lib/storage.js';
import { scopeRecordsToSection, sectionScope, sectionTitle } from '../lib/section-scope';
import { enhanceSelects } from './select-menu';
import { createNetwork } from './network';
import { dashboardCopy } from './copy';
import { flattenTypes, selectRecords, countsBy, selectionLink, UNKNOWN } from './statistics.js';
import type { types as sourceTypes, topics as sourceTopics } from './data';

type Type = (typeof sourceTypes)[number];
type Topic = (typeof sourceTopics)[number];
// What can be filtered. Volume and theme are kept separately, in Scope.
type Filter = 'county' | 'collector' | 'narrator' | 'translation';
type Filters = Partial<Record<Filter, string>>;
// One tale with the details of its theme copied onto it.
type Row = Type['records'][number] & {
  typeId: string;
  code: string;
  typeLv: string;
  typeDe: string;
  topic: string;
};
// The chosen volume (topic) and theme (type), if any.
type Scope = { topic?: Topic; type?: Type };
type Options = {
  types: Type[];
  topics: Topic[];
  base: string;
  lang: () => 'lv' | 'de' | 'en';
  scopeChange: (topic?: Topic, type?: Type) => void;
  stateChange: (push?: boolean) => void;
  metadataLabels: Record<string, Record<string, string>>;
};
// Sets up the dashboard and returns read/write (page address) and render.
export function createDashboard(options: Options) {
  const { types, topics, base, lang, metadataLabels } = options;
  // The display name of a stored value, e.g. of a county code.
  const named = (field: string, value: string) => metadataLabels[field]?.[value] || value;
  const all = flattenTypes(types) as Row[];
  const root = document.getElementById('ml-dashboard-content')!;
  // The graph. When the user changes it, the text panel starts from its top again.
  const network = createNetwork({
    types,
    topics,
    lang,
    metadataLabels,
    sync: () => options.stateChange(false),
    change: (step) => {
      previewSize = 12;
      render();
      if (step !== 'none') options.stateChange(step === 'push');
    },
  });
  network.attach(root);
  const tr = (key: keyof typeof dashboardCopy.en) => dashboardCopy[lang()][key];
  // Makes a value safe to put into HTML.
  const esc = (value: unknown) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
    );
  // Theme title in the interface language, and theme number without spaces (used in addresses).
  const name = (type: Type) => type[lang()] || type.lv;
  const key = (type: Type) => type.code.replace(/\s/g, '');
  // Sort orders chosen on the Overview tab. This tab does not use them; it only keeps them
  // in the address, so that switching tabs does not lose them.
  let overviewSorts: Record<string, string> = {};
  // ---- State ----
  let filters: Filters = {};
  let scope: Scope = {};
  let panelOpen = false;
  // How many texts the panel shows; "show more" adds 12.
  let previewSize = 12;
  // Language of the texts in the panel: lv, de or both.
  let textMode: string = readStoredTextMode('teikas-network-content-mode');
  // A fixed set of tales passed in the address (?selection=...).
  let recordSelection: string | null = null;
  // A section of a theme passed in the address (?section=...).
  let section = '';
  // The tales that pass every filter. With `skip`, that one filter is ignored: a filter's
  // own menu has to list all the values that can still be chosen.
  const cohort = (skip = '') =>
    selectRecords(
      scopeRecordsToSection(scopeRecordsToSelection(all, recordSelection), section),
      { topic: scope.topic?.id, type: scope.type?.id },
      filters,
      skip,
    ) as Row[];
  // ---- Page address ----
  // Takes the state from the address. Unknown values are ignored.
  function read(params: URLSearchParams) {
    recordSelection = params.get('selection');
    section = sectionScope(params.get('section'));
    network.read(params);
    filters = {};
    overviewSorts = {};
    for (const field of ['topic', 'type', 'county', 'collector']) {
      const value = params.get(`sort_${field}`);
      if (
        value &&
        ['count-desc', 'count-asc', 'name', ...(field === 'type' ? ['code'] : [])].includes(value)
      )
        overviewSorts[field] = value;
    }
    for (const field of ['county', 'collector', 'narrator', 'translation'] as Filter[]) {
      const value = params.get(field);
      if (!value) continue;
      if (field === 'translation' && !['translated', 'original'].includes(value)) continue;
      filters[field] = value;
    }
    panelOpen = params.get('texts') === '1';
    previewSize = 12;
  }
  // Puts the state into the address.
  function write(params: URLSearchParams) {
    if (section) params.set('section', section);
    if (recordSelection !== null) params.set('selection', recordSelection);
    network.write(params);
    for (const [field, value] of Object.entries(filters)) if (value) params.set(field, value);
    if (panelOpen) params.set('texts', '1');
    for (const [field, value] of Object.entries(overviewSorts))
      if (value !== 'count-desc') params.set(`sort_${field}`, value);
  }
  // ---- Parts of the page ----
  // Text shown on the chip of a filter.
  function label(field: Filter, value: string) {
    if (value === UNKNOWN) return tr('unknown');
    if (field === 'translation') return tr(value as 'translated' | 'original');
    return named(field, value);
  }
  // The active filters, each with a button to remove it.
  function chips() {
    const choices: Array<{ field: string; value: string; label: string }> = [];
    if (scope.topic)
      choices.push({ field: 'topic', value: scope.topic.id, label: scope.topic[lang()] });
    if (scope.type)
      choices.push({ field: 'type', value: key(scope.type), label: name(scope.type) });
    if (section)
      choices.push({
        field: 'section',
        value: section,
        label: `${tr('sectionTag')}: ${sectionTitle(all, section, lang())}`,
      });
    if (recordSelection !== null)
      choices.push({
        field: 'selection',
        value: '',
        label: `${tr('selectionTag')} (${scopeRecordsToSelection(all, recordSelection).length.toLocaleString(lang())})`,
      });
    for (const [field, value] of Object.entries(filters))
      choices.push({ field, value: value!, label: label(field as Filter, value!) });
    return `<div class="ml-dashboard-filters" aria-label="${tr('active')}">${choices.length ? choices.map((choice) => `<button type="button" data-filter-category="${choice.field}" data-remove-filter="${choice.field}" aria-label="${esc(tr('remove') + ': ' + choice.label)}">${esc(choice.label)}<i data-lucide="x"></i></button>`).join('') : ''}${choices.length ? `<button type="button" data-reset-stats class="ml-reset">${tr('reset')}<i data-lucide="rotate-ccw"></i></button>` : ''}</div>`;
  }
  // The first 220 characters of a tale, in the chosen language.
  function previewText(row: Row) {
    const no = row.excerptLv || '',
      en = row.excerptDe || '';
    const shorten = (text: string) =>
      esc(text.length > 220 ? text.slice(0, 220).trimEnd() + '…' : text);
    if (textMode === 'parallel')
      return `<p lang="lv">${shorten(no)}</p>${en ? `<p class="ml-preview-en" lang="de">${shorten(en)}</p>` : ''}`;
    return `<p lang="${textMode === 'de' && en ? 'de' : 'lv'}">${shorten(textMode === 'de' && en ? en : no)}</p>${textMode === 'de' && !en ? `<small>${tr('unavailable')}</small>` : ''}`;
  }
  // The side panel listing the selected tales.
  function textPanel(rows: Row[]) {
    if (!panelOpen) return '';
    const sorted = [...rows].sort((a, b) =>
      a.sourceTextId.localeCompare(b.sourceTextId, 'en', { numeric: true }),
    );
    return `<aside class="ml-text-panel ml-inline-texts ml-network-texts" aria-labelledby="ml-text-panel-title"><div class="ml-text-panel-heading"><div><span>${tr('preview')}</span><h3 id="ml-text-panel-title">${tr('sideTitle')} <b>${rows.length}</b></h3></div><button type="button" data-close-texts aria-label="${tr('close')}"><i data-lucide="x"></i></button></div><p class="ml-panel-hint">${tr('sideHint')}</p>${rows.length ? `<a class="icon-link ml-selection-explorer" href="${selectionLink(base, rows)}" target="_blank" rel="noopener">${tr('openExplorer')}<i data-lucide="external-link"></i></a>` : ''}<div class="ml-preview-mode" role="group" aria-label="${tr('textLanguage')}">${['lv', 'de', 'parallel'].map((mode) => `<button type="button" data-preview-mode="${mode}" aria-pressed="${textMode === mode}">${mode === 'parallel' ? 'LV & DE' : mode.toUpperCase()}</button>`).join('')}</div><div class="ml-preview-scroll">${
      !rows.length
        ? `<p>${tr('noRecords')}</p><p>${tr('emptyHint')}</p>`
        : `<ol>${sorted
            .slice(0, previewSize)
            .map(
              (row) =>
                `<li><small>${esc(row.sourceTextId)} · ${esc(row.code)}</small><h4><a href="${base}teksti/${row.id}/" target="_blank" rel="noopener">${esc(textMode === 'de' ? row.titleDe || row.titleLv : row.titleLv)}</a></h4><p class="ml-preview-metadata">${esc([row.placeName, row.year, named('collector', row.collector)].filter(Boolean).join(' · '))}</p>${previewText(row)}<a class="ml-read-full icon-link" href="${base}teksti/${row.id}/" target="_blank" rel="noopener">${tr('read')}<i data-lucide="external-link"></i></a></li>`,
            )
            .join(
              '',
            )}</ol>${sorted.length > previewSize ? `<button type="button" data-more-texts class="ml-more-texts">${tr('more')} (${Math.min(12, sorted.length - previewSize)})</button>` : ''}`
    }</div></aside>`;
  }
  // The filter menus shown next to the graph.
  function networkFilters() {
    const select = (
      field: string,
      title: string,
      current: string,
      choices: Array<[string, string]>,
    ) => {
      if (current && !choices.some(([value]) => value === current))
        choices = [...choices, [current, label(field as Filter, current)]];
      return `<label class="ml-network-filter-field"><span class="platform-filter-label">${title}</span><select aria-label="${title}" data-network-filter="${field}"><option value="">${tr('all')}</option>${choices.map(([value, text]) => `<option value="${esc(value)}" ${current === value ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
    };
    return (
      select(
        'topic',
        tr('topics'),
        scope.topic?.id || '',
        topics.map((t) => [t.id, t[lang()]]),
      ) +
      select(
        'type',
        tr('types'),
        scope.type ? key(scope.type) : '',
        types
          .filter((t) => !scope.topic || t.topic === scope.topic.id)
          .map((t) => [key(t), name(t)]),
      ) +
      (['county', 'collector', 'narrator'] as const)
        .map((field) =>
          select(
            field,
            tr(
              field === 'county' ? 'counties' : field === 'collector' ? 'collectors' : 'narrators',
            ),
            filters[field] || '',
            [...countsBy(cohort(field), field)]
              .sort((a, b) =>
                field === 'collector' || field === 'narrator'
                  ? comparePersonNames(named(field, a[0]), named(field, b[0]))
                  : named(field, a[0]).localeCompare(named(field, b[0]), lang()),
              )
              .map(([value, count]) => [
                value,
                `${value === UNKNOWN ? tr('unknown') : named(field, value)} (${count})`,
              ]),
          ),
        )
        .join('') +
      select('translation', tr('translation'), filters.translation || '', [
        ['translated', tr('translated')],
        ['original', tr('original')],
      ])
    );
  }
  // The tales behind the current drawing: the filters, narrowed by what is selected in the graph.
  const resultRows = (): Row[] => network.selectedRows(cohort());
  // ---- Drawing ----
  // Rebuilds the dashboard and lets network.ts draw the graph into it.
  function render(nextScope: Scope = scope) {
    const previousStage = root.querySelector('.ml-network-stage');
    const stageScroll = {
      top: previousStage?.scrollTop || 0,
      left: previousStage?.scrollLeft || 0,
    };
    if (scope.topic !== nextScope.topic || scope.type !== nextScope.type) previewSize = 12;
    scope = nextScope;
    const rows = cohort();
    const networkHtml = network.render(
      rows,
      networkFilters(),
      panelOpen,
      `<button type="button" data-export-stats ${!rows.length ? 'disabled' : ''}><i data-lucide="download"></i>${tr('csv')}</button>`,
    );
    const selectedRows = resultRows();
    const copy = network.copy();
    // Plain links: data-page.ts catches the click and reloads the page with the other tab.
    const tab = (mode: 'network' | 'overview', icon: string, text: string) =>
      `<a href="${esc(placeSelection(`${base}dati/${location.search}#${mode}`, new URLSearchParams(location.hash.slice(1)).get('selection')))}" data-data-view="${mode}" aria-current="${mode === 'network' ? 'page' : 'false'}"><i data-lucide="${icon}"></i>${text}</a>`;
    const tabs =
      tab('network', 'network', copy.network) +
      tab('overview', 'chart-no-axes-column', copy.overview);
    const zeroState = !rows.length
      ? `<div class="ml-zero-state" role="status"><strong>${tr('noRecords')}</strong><p>${tr('emptyHint')}</p><button type="button" data-reset-stats>${tr('reset')}</button></div>`
      : '';
    root.innerHTML = `<div class="ml-research-dashboard"><div class="ml-dashboard-canvas"><header class="ml-research-heading"><div class="ml-data-view-switch" role="group" aria-label="${copy.network}">${tabs}</div><div class="ml-research-intro"><h2 id="ml-dashboard-title" class="sr-only" tabindex="-1">${copy.title}</h2><p>${copy.hint}</p></div></header><p id="ml-stats-status" role="status"></p>${networkHtml}${zeroState}</div>${textPanel(selectedRows)}</div>`;
    // Move the text panel and the chips into the graph's frame, so they stay visible in full screen.
    const panel = root.querySelector('.ml-network-texts');
    if (panel) root.querySelector('.ml-network-surface')?.append(panel);
    root.querySelector('.ml-network-workspace')?.insertAdjacentHTML('afterbegin', chips());
    network.mount(root);
    enhanceSelects(root);
    // Keep the scroll position, unless the graph itself is different.
    const stage = root.querySelector('.ml-network-stage');
    if (stage && !network.graphChanged) {
      stage.scrollTop = stageScroll.top;
      stage.scrollLeft = stageScroll.left;
    }
    document
      .querySelectorAll<HTMLElement>(
        '.ml-research-heading,.ml-data-view-switch,.data-overview-tabs,.data-help-footer,.ml-dashboard-filters,.site-header,.ml-hero,.site-footer,.skip-link',
      )
      .forEach((element) => (element.inert = network.presentation));
    // Presentation expands the whole workspace; only the surrounding page is inert.
    const filterOverlay =
      network.presentation &&
      matchMedia('(max-width:850px)').matches &&
      !root.querySelector<HTMLElement>('.ml-network-filters')?.hidden;
    root.querySelector<HTMLElement>('.ml-network-surface')?.toggleAttribute('inert', filterOverlay);
    if (network.presentation) {
      const focusScope = root.querySelector<HTMLElement>(
        filterOverlay ? '.ml-network-filters' : '.ml-network-workspace',
      );
      if (!focusScope?.contains(document.activeElement))
        root
          .querySelector<HTMLElement>(
            filterOverlay ? '.ml-mobile-filter-close' : '[data-network-action="fullscreen"]',
          )
          ?.focus({ preventScroll: true });
    }
    document.body.classList.toggle('ml-network-presented', network.presentation);
    window.dispatchEvent(new Event('lucide-refresh'));
  }
  // ---- Changes ----
  // Redraws after a filter changed.
  function update() {
    network.reset();
    previewSize = 12;
    render();
    options.stateChange();
  }
  // Removes one filter. Volume and theme are owned by the caller (scopeChange).
  function remove(field: string) {
    network.reset();
    if (field === 'topic') {
      options.scopeChange(undefined, undefined);
      return;
    }
    if (field === 'type') {
      options.scopeChange(scope.topic, undefined);
      return;
    }
    if (field === 'section') section = '';
    else if (field === 'selection') recordSelection = null;
    else delete filters[field as Filter];
    update();
  }
  function reset() {
    network.reset();
    filters = {};
    section = '';
    recordSelection = null;
    options.scopeChange(undefined, undefined);
  }
  // ---- Events ----
  // One listener for all buttons; the data-* attribute says which button was pressed.
  root.addEventListener('click', async (event) => {
    if (network.suppressClick) return;
    const target = event.target as Element;
    if (target.closest('[data-network-action="fullscreen"]')) panelOpen = false;
    if (network.handleClick(root, target, event)) return;
    const button = target.closest<HTMLElement>('button');
    if (!button) return;
    if (button.dataset.networkAction === 'texts') {
      panelOpen = !panelOpen;
      previewSize = 12;
      render();
      options.stateChange();
      if (panelOpen) {
        const panel = root.querySelector<HTMLElement>('.ml-network-texts');
        panel?.scrollIntoView({ block: 'start', behavior: 'instant' });
        panel?.querySelector<HTMLElement>('[data-close-texts]')?.focus({ preventScroll: true });
      } else
        root
          .querySelector<HTMLElement>('[data-network-action="texts"]')
          ?.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.removeFilter) {
      remove(button.dataset.removeFilter);
      return;
    }
    if (button.hasAttribute('data-reset-stats')) {
      reset();
      return;
    }
    if (button.hasAttribute('data-close-texts')) {
      panelOpen = false;
      render();
      options.stateChange();
      root
        .querySelector<HTMLElement>('[data-network-action="texts"]')
        ?.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.previewMode) {
      textMode = button.dataset.previewMode;
      render();
      root
        .querySelector<HTMLElement>(`[data-preview-mode="${textMode}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (button.hasAttribute('data-more-texts')) {
      const scroll = root.querySelector('.ml-preview-scroll')?.scrollTop || 0;
      previewSize += 12;
      render();
      const panel = root.querySelector('.ml-preview-scroll');
      if (panel) panel.scrollTop = scroll;
      return;
    }
    if (button.hasAttribute('data-share-stats') || button.hasAttribute('data-copy-stats')) {
      try {
        await navigator.clipboard.writeText(location.href);
        document.getElementById('ml-stats-status')!.textContent = tr('copied');
      } catch {
        document.getElementById('ml-stats-status')!.textContent = tr('copyFailed');
      }
      return;
    }
    // CSV of the selected tales. A leading = + @ - is quoted so spreadsheets do not run it.
    if (button.hasAttribute('data-export-stats')) {
      const rows = resultRows(),
        columns = [
          'source_id',
          'record_id',
          'chapter_code',
          'chapter_lv',
          'chapter_de',
          'volume',
          'title_lv',
          'title_de',
          'place',
          'source',
          'collector',
          'narrator',
          'collection_year',
          'german_translation',
          'archive_signature',
          'source_url',
          'record_url',
        ];
      const cell = (value: unknown) => {
        const text = String(value ?? '');
        return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
      };
      const values = rows.map((row) => [
        row.sourceTextId,
        row.id,
        row.code,
        row.typeLv,
        row.typeDe,
        row.topic,
        row.titleLv,
        row.titleDe,
        named('county', row.county),
        named('place', row.place),
        named('collector', row.collector),
        named('narrator', row.narrator),
        row.year,
        row.translated,
        row.archiveSignature,
        row.sourceUrl,
        new URL(`${base}teksti/${row.id}/`, location.origin).href,
      ]);
      const blob = new Blob(
        ['\uFEFF' + [columns, ...values].map((row) => row.map(cell).join(',')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' },
      );
      const href = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = href;
      link.download = 'teikas-network-selection.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    }
  });
  // The drop-down menus: graph settings first, then the filters.
  root.addEventListener('change', (event) => {
    const target = event.target as HTMLSelectElement;
    if (network.handleSetting(root, target)) return;
    if (target.dataset.networkFilter) {
      const field = target.dataset.networkFilter;
      network.reset();
      if (field === 'topic') {
        options.scopeChange(
          topics.find((t) => t.id === target.value),
          undefined,
        );
      } else if (field === 'type') {
        const type = types.find((t) => key(t) === target.value);
        options.scopeChange(type ? topics.find((t) => t.id === type.topic) : scope.topic, type);
      } else {
        if (target.value) filters[field as Filter] = target.value;
        else delete filters[field as Filter];
        update();
      }
      root
        .querySelector<HTMLElement>(`[data-network-filter="${field}"]`)
        ?.focus({ preventScroll: true });
    }
  });
  // Escape closes the text panel.
  document.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      panelOpen &&
      document.getElementById('ml-dashboard')?.hidden === false
    ) {
      panelOpen = false;
      render();
      options.stateChange();
      root
        .querySelector<HTMLElement>('[data-network-action="texts"]')
        ?.focus({ preventScroll: true });
    }
  });
  // Redraw when the window crosses one of the layout breakpoints.
  matchMedia('(max-width:950px)').addEventListener('change', () => render());
  matchMedia('(max-width:850px)').addEventListener('change', () => render());
  return { read, write, render };
}
