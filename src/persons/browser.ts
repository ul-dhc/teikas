// Script of the persons page (personas/): the table of collectors and narrators, its
// filters, sorting, saved and pinned people and the expandable rows.
import type { AuthorityLink } from '../lib/garamantas';
import {
  matchPerson,
  textsHref,
  explorationHrefs,
  sharedPersonSelectionUrl,
  createDiscoveryOrder,
  minimumSteps,
  personPageSize,
  resultStatusText,
} from './model.js';
import { decodeSelection } from '../lib/selection.js';
type Lang = 'lv' | 'de' | 'en';
const ui = JSON.parse(document.querySelector('#ui-translations')!.textContent || '{}') as Record<
  string,
  Record<Lang, string>
>;
const copy = Object.fromEntries(
  (['lv', 'de', 'en'] as Lang[]).map((lang) => [
    lang,
    Object.fromEntries(
      Object.entries(ui)
        .filter(([key]) => key.startsWith('persons.'))
        .map(([key, value]) => [key.slice(8), value[lang]]),
    ),
  ]),
) as Record<Lang, Record<string, string>>;
type Group = { id: string; label: string; ids: string[]; unknown?: boolean };
type Profile = {
  authorityLinks: AuthorityLink[];
  id: string;
  name: string;
  sortName: string;
  role: 'collector' | 'narrator';
  unknown: boolean;
  gender: string;
  notes: string;
  ids: string[];
  themes: Group[];
  places: Group[];
  peers: Group[];
};
type RecordRow = {
  id: string;
  titleLv: string;
  titleDe: string;
  excerptLv: string;
  excerptDe: string;
  chapterLv: string;
  chapterDe: string;
  placeId: string;
  place: string;
};
const root = document.querySelector<HTMLElement>('[data-people]')!;
const { base, profiles, records } = JSON.parse(
  document.querySelector('#people-data')!.textContent!,
) as { base: string; profiles: Profile[]; records: RecordRow[] };
const discoveryOrder = createDiscoveryOrder(profiles);
const byId = new Map(records.map((r) => [r.id, r])),
  peopleById = new Map(profiles.map((p) => [p.id, p]));
const names = new Map<string, Profile[]>();
for (const p of profiles) {
  const key = p.name.trim().toLocaleLowerCase('lv');
  names.set(key, [...(names.get(key) || []), p]);
}
const el = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
const query = el<HTMLInputElement>('[data-query]'),
  theme = el<HTMLSelectElement>('[data-theme-filter]'),
  place = el<HTMLSelectElement>('[data-place-filter]'),
  sort = el<HTMLSelectElement>('[data-sort]'),
  gender = el<HTMLSelectElement>('[data-gender]'),
  minimum = el<HTMLInputElement>('[data-minimum]'),
  savedOnly = el<HTMLInputElement>('[data-saved-only]');
const params = new URLSearchParams(location.search);
let role = params.get('role') || '',
  view = params.get('view') === 'table' ? 'table' : 'list',
  page = Math.max(1, Math.floor(Number(params.get('page'))) || 1),
  focusId = params.get('person') || params.get('collector') || params.get('narrator') || '',
  selection = new Set(decodeSelection(params.get('selection') || '', profiles)),
  selectionOnly = params.has('selection'),
  filtered: Profile[] = [];
// Another tab or a later page may have changed the pins, so they are read again before every change.
const readSaved = () => {
  try {
    return new Set<string>(
      JSON.parse(localStorage.getItem('teikas-person-saved') || '[]').filter((id: string) =>
        peopleById.has(id),
      ),
    );
  } catch {
    return new Set<string>();
  }
};
let saved = readSaved();
// The slider moves over these counts; most people have only a few legends.
const steps = minimumSteps(
  Math.max(...profiles.map((p) => p.ids.length)),
  Number(params.get('min')),
);
minimum.max = String(steps.length - 1);
const minimumCount = () => steps[Number(minimum.value)] ?? 1;
const expanded = new Set<string>(focusId ? [focusId] : []),
  size = personPageSize;
query.value = params.get('q') || '';
sort.value = [...sort.options].some((option) => option.value === params.get('sort'))
  ? params.get('sort')!
  : 'random';
gender.value = params.get('gender') || '';
minimum.value = String(Math.max(0, steps.indexOf(Number(params.get('min')))));
savedOnly.checked = params.get('saved') === '1' || params.get('pinned') === '1';
const filterQuery = matchMedia('(max-width:850px)');
let mobileFiltersOpen = Boolean(
  params.get('theme') ||
  params.get('place') ||
  params.get('gender') ||
  params.get('min') ||
  params.get('saved'),
);
function updateFilterDrawer() {
  el('.filter-sidebar').classList.toggle('filters-open', mobileFiltersOpen);
  el('#people-filter-body').hidden = filterQuery.matches && !mobileFiltersOpen;
  el('[data-filter-toggle]').setAttribute('aria-expanded', String(mobileFiltersOpen));
}
filterQuery.addEventListener('change', updateFilterDrawer);
updateFilterDrawer();
const language = (): Lang => {
  const value = document.documentElement.dataset.uiLang;
  return value === 'de' || value === 'en' ? value : 'lv';
};
const t = () => copy[language()],
  esc = (value: unknown) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
    );
const label = (p: Profile) =>
  t()[
    p.role === 'collector'
      ? p.gender === 'F'
        ? 'collectorF'
        : 'collector'
      : p.gender === 'F'
        ? 'narratorF'
        : 'narrator'
  ];
const themeNames = new Map(records.map((r) => [r.chapterLv, { lv: r.chapterLv, de: r.chapterDe }]));
const themeLabel = (id: string) => (language() === 'de' ? themeNames.get(id)?.de || id : id);
const localTitle = (r: RecordRow) =>
  language() === 'de' ? r.titleDe || r.titleLv : r.titleLv || r.titleDe;
const localExcerpt = (r: RecordRow) =>
  (language() === 'de' ? r.excerptDe || r.excerptLv : r.excerptLv || r.excerptDe) || '';
const legendCount = (n: number) =>
  language() === 'lv'
    ? `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'teika' : 'teikas'}`
    : `${n} ${language() === 'de' ? (n === 1 ? 'Sage' : 'Sagen') : n === 1 ? 'legend' : 'legends'}`;
let excerptsLoaded = false,
  excerptsFailed = false,
  excerptsRequest: Promise<void> | null = null;
function syncMinimum() {
  const count = minimumCount(),
    singular = new Intl.PluralRules(language()).select(count) === 'one';
  el('[data-minimum-output]').textContent = count <= 1 ? t().all : `${count}+`;
  minimum.setAttribute('aria-valuetext', String(count));
  // The rail is green from the thumb to the right end, as in the map's sliders.
  const range = Number(minimum.max) - Number(minimum.min || 0);
  minimum
    .closest<HTMLElement>('.dual-range')
    ?.style.setProperty(
      '--range-left',
      `${range > 0 ? ((Number(minimum.value) - Number(minimum.min || 0)) / range) * 100 : 0}%`,
    );
  el('[data-minimum-help]').textContent = t()[
    singular ? 'minimumHelpOne' : 'minimumHelpOther'
  ].replace('{count}', String(count));
}
// Text excerpts are a separate file, fetched only when a row is opened.
function loadExcerpts() {
  if (excerptsLoaded) return Promise.resolve();
  if (!excerptsRequest) {
    excerptsFailed = false;
    excerptsRequest = fetch(`${base}person-excerpts.json`)
      .then((response) => {
        if (!response.ok) throw Error('excerpts');
        return response.json();
      })
      .then((rows: RecordRow[]) => {
        for (const row of rows) {
          const record = byId.get(row.id);
          if (record) Object.assign(record, row);
        }
        excerptsLoaded = true;
      })
      .catch(() => {
        excerptsRequest = null;
        excerptsFailed = true;
      });
  }
  return excerptsRequest;
}
// Titles and excerpts arrive after the rows are drawn. Only the excerpt part of each open row is
// drawn again, so a 'Show all' list or a selection in the same row stays as it is. A row that is
// opened after the file has arrived is drawn from the loaded data and needs nothing.
function paintExcerpts() {
  root.querySelectorAll<HTMLDetailsElement>('[data-detail][open]').forEach((details) => {
    const section = details.querySelector('[data-person-excerpts]');
    if (section) section.innerHTML = excerptsHtml(peopleById.get(details.dataset.detail!)!);
  });
}
async function refreshExcerpts() {
  if (excerptsLoaded) return;
  const request = loadExcerpts();
  paintExcerpts();
  await request;
  paintExcerpts();
}
// The bucket of legends without a collector or narrator is not a person: it is named in the
// interface language, like the same bucket in the lists of connected people.
const displayName = (p: Profile) =>
  p.unknown ? (p.role === 'collector' ? t().unknownCollector : t().unknownNarrator) : p.name;
const peerLabel = (p: Profile, g: Group) =>
  g.unknown ? (p.role === 'narrator' ? t().unknownCollector : t().unknownNarrator) : g.label;
function personHref(id: string) {
  return `${base}personas/?person=${encodeURIComponent(id)}`;
}
// A theme or place from an old link that no longer exists stays selected and matches nobody.
function choose(select: HTMLSelectElement, value: string) {
  if (value && ![...select.options].some((option) => option.value === value))
    select.add(new Option(value, value));
  select.value = value;
}
function populateFilters() {
  const previousTheme = theme.value,
    previousPlace = place.value;
  theme.innerHTML =
    `<option value="">${esc(t().allThemes)}</option>` +
    [...themeNames.keys()]
      .filter(Boolean)
      .sort((a, b) => themeLabel(a).localeCompare(themeLabel(b), language()))
      .map((id) => `<option value="${esc(id)}">${esc(themeLabel(id))}</option>`)
      .join('');
  const places = new Map(records.filter((r) => r.placeId).map((r) => [r.placeId, r.place]));
  place.innerHTML =
    `<option value="">${esc(t().allPlaces)}</option>` +
    [...places]
      .sort((a, b) => a[1].localeCompare(b[1], 'lv'))
      .map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`)
      .join('');
  choose(theme, previousTheme);
  choose(place, previousPlace);
}
function syncPersonFilterMenus() {
  for (const [key, select, searchKey] of [
    ['theme', theme, 'map.searchThemes'],
    ['place', place, 'map.searchPlaces'],
    ['gender', gender, 'map.searchGenders'],
  ] as const) {
    const search = el<HTMLInputElement>(`[data-person-filter-search="${key}"]`),
      searchLabel = ui[searchKey][language()].replace(/…$/, '');
    search.placeholder = searchLabel + '…';
    search.setAttribute('aria-label', searchLabel);
    el(`[data-person-filter-search-label="${key}"]`).textContent = searchLabel;
    el(`[data-person-filter-label="${key}"]`).textContent = select.value
      ? select.selectedOptions[0].textContent
      : key === 'gender'
        ? t().all
        : ui['filters.allF'][language()];
    const term = search.value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase();
    el(`[data-person-filter-options="${key}"]`).innerHTML = [...select.options]
      .map((option) => {
        const matches = (option.textContent || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLocaleLowerCase()
          .includes(term);
        return `<label ${matches ? '' : 'hidden'}><input type="radio" name="person-filter-${key}" value="${esc(option.value)}" data-person-filter-choice="${key}" ${option.selected ? 'checked' : ''} /><span>${esc(option.textContent)}</span></label>`;
      })
      .join('');
  }
  syncMinimum();
  minimum.setAttribute('aria-label', t().minimum);
  el('[data-person-download-label]').textContent = ui['browser.download'][language()];
  const hasSelection = Boolean(
    query.value.trim() ||
    role ||
    theme.value ||
    place.value ||
    gender.value ||
    minimumCount() > 1 ||
    savedOnly.checked ||
    focusId ||
    selectionOnly,
  );
  el<HTMLButtonElement>('[data-reset]').hidden = !hasSelection;
  el<HTMLButtonElement>('[data-copy-link]').hidden = !hasSelection;
  el('[data-copy-link]').dataset.tooltip = t().copyLink;
}
// Writes the filters into the address.
function syncUrl() {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({
    q: query.value.trim(),
    role,
    theme: theme.value,
    place: place.value,
    sort: sort.value === 'random' ? '' : sort.value,
    gender: gender.value,
    min: minimumCount() > 1 ? String(minimumCount()) : '',
    saved: savedOnly.checked ? '1' : '',
    view: view === 'table' ? 'table' : '',
    page: page > 1 ? String(page) : '',
    person: focusId,
    selection: [...selection].join(','),
  }))
    if (value) next.set(key, value);
  if (selectionOnly) next.set('selection', [...selection].join(','));
  history.replaceState(null, '', `${location.pathname}${next.size ? '?' + next : ''}`);
}
const personMatch = (p: Profile) =>
  matchPerson(p, byId, query.value, theme.value, place.value) as {
    records: RecordRow[];
    places: string[];
  };
function placeMatchHint(p: Profile) {
  const places = personMatch(p).places;
  return places.length
    ? `<p class="result-metadata person-summary" data-person-place-match>${esc(places.length === 1 ? t().legendPlace : t().legendPlaces)}: ${places.map(esc).join(' · ')}</p>`
    : '';
}
function groupLink(p: Profile, g: Group) {
  return textsHref(base, p, g.ids);
}
function groupList(p: Profile, groups: Group[], kind: 'themes' | 'places' | 'peers') {
  const item = (g: Group) =>
    `<li><a href="${esc(kind === 'peers' ? personHref(g.id) : groupLink(p, g))}"><span>${esc(kind === 'themes' ? themeLabel(g.id) : kind === 'peers' ? peerLabel(p, g) : g.label)}</span><span>${g.ids.length}</span></a></li>`;
  return `<ul>${groups.slice(0, 5).map(item).join('')}</ul>${groups.length > 5 ? `<details><summary>${esc(t().showAll)} (${groups.length})</summary><ul>${groups.slice(5).map(item).join('')}</ul></details>` : ''}`;
}
// The first two texts of the person. Before the file of titles has arrived there is a note, and
// after a failed download a note with a button to try again; with nothing to show, no heading.
function excerptsHtml(p: Profile) {
  const shown = (personMatch(p).records as RecordRow[])
    .filter((r) => r.titleLv || r.titleDe)
    .slice(0, 2);
  if (!shown.length)
    return excerptsLoaded
      ? ''
      : excerptsFailed
        ? `<p class="result-metadata" role="alert">${esc(t().excerptsFailed)} <button type="button" class="text-button" data-retry-excerpts>${esc(t().retry)}</button></p>`
        : `<p class="result-metadata" role="status">${esc(t().excerptsLoading)}</p>`;
  return `<section class="person-excerpts"><h3 class="result-section-title">${esc(t().preview)}</h3><ol>${shown
    .map(
      (r) =>
        `<li><a href="${base}teksti/${encodeURIComponent(r.id)}/">${esc(localTitle(r))}</a><p class="result-excerpt">${esc(localExcerpt(r).slice(0, 240))}${localExcerpt(r).length > 240 ? '…' : ''}</p></li>`,
    )
    .join('')}</ol></section>`;
}
function detailsBody(p: Profile) {
  const sameNames = (names.get(p.name.trim().toLocaleLowerCase('lv')) || []).filter(
    (other) => other.id !== p.id,
  );
  return `<div class="person-detail-body">${sameNames.length ? `<p class="result-metadata person-identity-note">${esc(t().identity)} ${sameNames.map((other) => `<a href="${esc(personHref(other.id))}">${esc(displayName(other))} · ${esc(label(other))}</a>`).join(' · ')}</p>` : ''}
 <div class="read-full-person person-detail-grid"><section class="person-stat"><h3 class="person-stat-title">${esc(t().themes)} (${p.themes.length})</h3>${groupList(p, p.themes, 'themes')}</section><section class="person-stat"><h3 class="person-stat-title">${esc(t().places)} (${p.places.length})</h3>${groupList(p, p.places, 'places')}</section>${p.peers.length ? `<section class="person-stat"><h3 class="person-stat-title">${esc(p.role === 'narrator' ? t().peersCollector : t().peersNarrator)} (${p.peers.length})</h3>${groupList(p, p.peers, 'peers')}</section>` : ''}</div>
 <div data-person-excerpts>${excerptsHtml(p)}</div>

 ${p.notes ? `<div class="result-metadata person-source"><p>${esc(t().notes)}: ${esc(p.notes)}</p></div>` : ''}</div>`;
}
function authorityActions(p: Profile) {
  return (p.authorityLinks || [])
    .map((link) => {
      const description = ui['authority.openProfile'][language()];
      return `<a class="person-authority-action" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(description)}" data-tooltip="${esc(description)}"><i data-lucide="contact-round" aria-hidden="true"></i></a>`;
    })
    .join('');
}

function explorationActions(p: Profile) {
  const hrefs = explorationHrefs(base, p);
  const actions = [
    { href: hrefs.map, icon: 'map-pin', label: t().map },
    { href: hrefs.network, icon: 'network', label: t().network },
    { href: hrefs.overview, icon: 'chart-no-axes-column', label: t().overview },
  ];
  return `<div class="exploration-actions person-exploration-actions">${actions.map((action) => `<a href="${esc(action.href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`${action.label}: ${displayName(p)}`)}" data-tooltip="${esc(action.label)}"><i data-lucide="${action.icon}" aria-hidden="true"></i></a>`).join('')}${authorityActions(p)}</div>`;
}
function saveButton(p: Profile) {
  const pinned = saved.has(p.id),
    action = pinned ? t().unpin : t().save;
  return `<button class="pin-button person-save" type="button" data-save="${esc(p.id)}" aria-pressed="${pinned}" aria-label="${esc(`${action}: ${displayName(p)}`)}" data-tooltip="${esc(action)}"><i data-lucide="pin" aria-hidden="true"></i></button>`;
}
function row(p: Profile) {
  const matches = personMatch(p).records,
    ids = matches.map((r) => r.id);
  return `<li class="result-card person-row${saved.has(p.id) ? ' is-pinned' : ''}" id="person-${esc(p.id)}"><div><h2><a href="${esc(personHref(p.id))}" data-open-person="${esc(p.id)}" aria-expanded="${expanded.has(p.id)}" aria-controls="person-details-${esc(p.id)}">${esc(displayName(p))}</a></h2><p class="result-metadata person-meta"><span class="person-role">${esc(label(p))}</span><span>${legendCount(p.ids.length)}</span></p>
 ${placeMatchHint(p)}
 ${
   p.themes.length
     ? `<p class="result-metadata person-summary">${esc(t().themes)}: ${p.themes
         .slice(0, 3)
         .map((g) => `<a href="${esc(groupLink(p, g))}">${esc(themeLabel(g.id))}</a>`)
         .join(' · ')}</p>`
     : ''
 }
 ${
   p.peers.length
     ? `<p class="result-metadata person-summary">${esc(p.role === 'narrator' ? t().peersCollector : t().peersNarrator)}: ${p.peers
         .slice(0, 2)
         .map((g) => `<a href="${esc(personHref(g.id))}">${esc(peerLabel(p, g))}</a>`)
         .join(' · ')}${p.peers.length > 2 ? ` (+${p.peers.length - 2})` : ''}</p>`
     : ''
 }
 ${theme.value || place.value ? `<p class="result-metadata person-summary">${legendCount(matches.length)} ${esc(t().matched)}</p>` : ''}</div>
 <div class="person-actions"><a class="read-full person-read" href="${esc(textsHref(base, p, ids))}">${esc(t().read)} (${ids.length}) <i data-lucide="arrow-right" aria-hidden="true"></i></a><div class="person-quick-actions">${explorationActions(p)}${saveButton(p)}</div></div>
 <details class="result-preview person-details" id="person-details-${esc(p.id)}" data-detail="${esc(p.id)}" ${expanded.has(p.id) ? 'open' : ''}><summary>${esc(t().more)}</summary><div data-detail-content>${expanded.has(p.id) ? detailsBody(p) : ''}</div></details></li>`;
}
// The table of people.
function table(rows: Profile[]) {
  return `<div class="people-table-wrap" tabindex="0" role="region" aria-label="${esc(t().table)}"><table class="people-table"><thead><tr class="list-head person-table-row">${[
    'name',
    'role',
    'count',
    'gender',
  ]
    .map((field) => {
      const asc = field === 'count' ? 'count-asc' : field,
        desc = field === 'count' ? 'count' : `${field}-desc`,
        direction = sort.value === asc ? 'ascending' : sort.value === desc ? 'descending' : 'none';
      return `<th scope="col" aria-sort="${direction}"><button type="button" data-person-column="${field}" aria-pressed="${direction !== 'none'}">${esc(t()[field])} <i data-lucide="${direction === 'ascending' ? 'arrow-up' : direction === 'descending' ? 'arrow-down' : 'arrow-up-down'}" aria-hidden="true"></i></button></th>`;
    })
    .join('')}<th scope="col"><span>${esc(t().read)}</span></th></tr></thead><tbody>${rows
    .map(
      (p) =>
        `<tr class="result-card person-table-row ${saved.has(p.id) ? 'is-pinned' : ''}"><td><h2><a href="${esc(personHref(p.id))}">${esc(displayName(p))}</a></h2>${placeMatchHint(p)}</td><td class="result-type">${esc(label(p))}</td><td class="result-legendcount">${p.ids.length}</td><td class="result-gender">${esc(p.gender === 'F' ? t().female : p.gender === 'M' ? t().male : t().unknown)}</td><td><a class="read-full person-read" href="${esc(
          textsHref(
            base,
            p,
            personMatch(p).records.map((r: RecordRow) => r.id),
          ),
        )}">${esc(t().read)} <i data-lucide="arrow-right" aria-hidden="true"></i></a><div class="person-quick-actions">${explorationActions(p)}${saveButton(p)}</div></td></tr>`,
    )
    .join('')}</tbody></table></div>`;
}
// The note under the filters. It is cleared before it is written again, so that a screen reader
// announces a repeated message. A plain note goes away by itself after 8 seconds. A note with a
// link stays, with the link in a field to copy from, for a browser that refuses the clipboard,
// until the list is redrawn.
let showTimer = 0,
  hideTimer = 0;
function say(text: string, link = '') {
  const feedback = el('[data-feedback]');
  clearTimeout(showTimer);
  clearTimeout(hideTimer);
  feedback.replaceChildren();
  if (!text) return;
  showTimer = window.setTimeout(() => {
    feedback.append(text);
    if (link) {
      const field = document.createElement('input');
      field.readOnly = true;
      field.value = link;
      field.setAttribute('aria-label', text);
      field.addEventListener('focus', () => field.select());
      feedback.append(field);
      field.focus();
    } else hideTimer = window.setTimeout(() => feedback.replaceChildren(), 8000);
  }, 50);
}
const resultStatus = () => resultStatusText(filtered.length, language(), t().people, t().person);
const mobileCards = matchMedia('(max-width:850px)');
mobileCards.addEventListener('change', () => render());
/** Pinned people first, then the chosen sort; ties fall back to the name, then the id. */
function comparePeople(a: Profile, b: Profile) {
  const pinned = Number(saved.has(b.id)) - Number(saved.has(a.id));
  if (pinned) return pinned;
  const names = a.sortName.localeCompare(b.sortName, 'lv');
  const field = sort.value.replace(/-desc$/, '');
  const value = (p: Profile) =>
    field === 'role'
      ? label(p)
      : field === 'gender'
        ? p.gender === 'F'
          ? t().female
          : p.gender === 'M'
            ? t().male
            : ''
        : p.sortName;
  const first = value(a),
    second = value(b);
  const missing = field === 'gender' ? Number(!first) - Number(!second) : 0;
  // Names follow Latvian order in every interface language; only the translated labels of
  // the role and gender columns follow the interface language.
  const textOrder =
    first.localeCompare(second, field === 'name' ? 'lv' : language()) *
    (sort.value.endsWith('-desc') ? -1 : 1);
  const primary =
    sort.value === 'random'
      ? discoveryOrder.get(a.id)! - discoveryOrder.get(b.id)!
      : sort.value === 'count'
        ? b.ids.length - a.ids.length
        : sort.value === 'count-asc'
          ? a.ids.length - b.ids.length
          : missing || textOrder;
  return primary || names || a.id.localeCompare(b.id);
}
// Redraws the list from the current filters.
function render() {
  say('');
  if (!saved.size) savedOnly.checked = false;
  el('[data-saved-only-filter]').hidden = !saved.size;
  const effectiveView = mobileCards.matches ? 'list' : view;
  const workspace = el('.people-workspace');
  workspace.dataset.view = 'list';
  workspace.dataset.personView = effectiveView;
  filtered = profiles.filter(
    (p) =>
      (!role || p.role === role) &&
      (!gender.value || (gender.value === 'unknown' ? !p.gender : p.gender === gender.value)) &&
      p.ids.length >= minimumCount() &&
      (!savedOnly.checked || saved.has(p.id)) &&
      (!focusId || p.id === focusId) &&
      (!selectionOnly || selection.has(p.id)) &&
      personMatch(p).records.length > 0,
  );
  filtered.sort(comparePeople);
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  page = Math.min(page, totalPages);
  const rows = filtered.slice((page - 1) * size, page * size);
  el('[data-result-status]').textContent = resultStatus();
  el('[data-person-results]').innerHTML = rows.length
    ? effectiveView === 'table'
      ? table(rows)
      : `<ol class="results-list people-results">${rows.map(row).join('')}</ol>`
    : `<div class="people-empty"><strong>${esc(t().empty)}</strong><p>${esc(t().adjust)}</p></div>`;
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((n) => n > 0 && n <= totalPages)
    .sort((a, b) => a - b);
  el('[data-person-pages]').innerHTML =
    totalPages > 1
      ? pageNumbers
          .map(
            (n, index) =>
              `${index && n - pageNumbers[index - 1] > 1 ? '…' : ''}${n === page ? `<input class="pagination-current" data-person-page-current type="number" min="1" max="${totalPages}" value="${page}" aria-label="${esc(`${t().page} ${page} ${t().of} ${totalPages}`)}" />` : `<button type="button" data-page="${n}" aria-label="${esc(`${t().page} ${n}`)}">${n}</button>`}`,
          )
          .join('')
      : '';
  el('[data-person-page-label]').textContent =
    (window as any).teikasT?.('browser.page', { page, total: totalPages }) ||
    `${t().page} ${page} ${t().of} ${totalPages}`;

  root
    .querySelectorAll<HTMLElement>('[data-role]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === role)));
  root
    .querySelectorAll<HTMLButtonElement>('button[data-view]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === effectiveView)));
  el<HTMLButtonElement>('[data-export]').disabled = !filtered.length;
  el('[data-person-download]').dataset.hasSelection = String(filtered.length > 0);
  const criterion = sort.value.startsWith('count') ? 'count' : sort.value.replace(/-desc$/, '');
  el('[data-person-sort-label]').textContent =
    t()[
      (
        {
          random: 'randomOrder',
          name: 'sortName',
          count: 'sortCount',
          role: 'sortRole',
          gender: 'sortGender',
        } as Record<string, string>
      )[criterion]
    ];
  const direction = el<HTMLButtonElement>('[data-person-sort-direction]'),
    descending = sort.value === 'count' || sort.value.endsWith('-desc');
  direction.hidden = criterion === 'random';
  direction.dataset.direction = descending ? 'descending' : 'ascending';
  const directionLabel =
    ui[descending ? 'browser.sortAscending' : 'browser.sortDescending'][language()];
  direction.setAttribute('aria-label', directionLabel);
  direction.dataset.tooltip = directionLabel;
  direction.querySelector<HTMLElement>('[data-lucide]')!.dataset.lucide = descending
    ? 'arrow-down'
    : 'arrow-up';
  const sortSummary = el('[data-person-sort-menu] summary');
  if (sort.value === 'random') sortSummary.dataset.tooltip = t().randomHint;
  else delete sortSummary.dataset.tooltip;
  root
    .querySelectorAll<HTMLElement>('[data-person-sort]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.personSort === criterion)),
    );
  const scopes = [
    ...(focusId
      ? [
          [
            'person',
            peopleById.has(focusId)
              ? `${label(peopleById.get(focusId)!)}: ${displayName(peopleById.get(focusId)!)}`
              : focusId,
          ],
        ]
      : []),
    ...(selectionOnly
      ? [
          [
            'selection',
            t().selectionTag.replace('{count}', selection.size.toLocaleString(language())),
          ],
        ]
      : []),
  ];
  el('[data-person-scope]').hidden = !scopes.length;
  el('[data-person-scope]').innerHTML = scopes
    .map(
      ([scope, text]) =>
        `<button type="button" data-remove-scope="${scope}">${esc(text)} <i data-lucide="x" aria-hidden="true"></i></button>`,
    )
    .join('');
  syncUrl();
  syncPersonFilterMenus();
  window.dispatchEvent(new Event('lucide-refresh'));
}
function translate() {
  root.querySelectorAll<HTMLElement>('[data-copy]').forEach((node) => {
    const key = node.dataset.copy as keyof typeof copy.lv;
    node.textContent = t()[key];
  });
  root
    .querySelectorAll<HTMLElement>('[data-copy-aria]')
    .forEach((node) =>
      node.setAttribute('aria-label', t()[node.dataset.copyAria as keyof typeof copy.lv]),
    );
  query.placeholder = t().searchPersonOrPlace.replace(/…$/, '') + '…';
  document.title = `${t().title} – Teikas`;
  populateFilters();
  render();
}
function clear() {
  root
    .querySelectorAll<HTMLInputElement>('[data-person-filter-search]')
    .forEach((input) => (input.value = ''));
  query.value = '';
  role = '';
  theme.value = '';
  place.value = '';
  gender.value = '';
  minimum.value = '0';
  savedOnly.checked = false;
  focusId = '';
  selection.clear();
  selectionOnly = false;
  page = 1;
  expanded.clear();
  render();
}
// A search or filter looks through everyone again: combined with a single person it could only match that person.
function changed() {
  focusId = '';
  page = 1;
  render();
}
query.addEventListener('input', changed);
[theme, place, gender, minimum, savedOnly].forEach((input) =>
  input.addEventListener('change', changed),
);
root
  .querySelectorAll<HTMLInputElement>('[data-person-filter-search]')
  .forEach((input) => input.addEventListener('input', syncPersonFilterMenus));
minimum.addEventListener('input', syncMinimum);
// An arrow key both moves to an option and selects it, so the menu stays open for browsing. Enter, Space or a click chooses and closes.
let browsing = false;
root.addEventListener('keydown', (event) => {
  const choice = (event.target as Element).closest<HTMLInputElement>('[data-person-filter-choice]');
  browsing = !!choice && event.key.startsWith('Arrow');
  if (!choice || event.key !== 'Enter') return;
  event.preventDefault();
  if (choice.checked) closeFilterMenu(choice);
  else choice.click();
});
root.addEventListener('pointerdown', () => {
  browsing = false;
});
function closeFilterMenu(option: HTMLElement) {
  const menu = option.closest<HTMLDetailsElement>('[data-person-filter]')!;
  menu.open = false;
  menu.querySelector('summary')!.focus();
}
root.addEventListener('change', (event) => {
  const choice = event.target as HTMLInputElement,
    key = choice.dataset.personFilterChoice;
  if (!key) return;
  const select = key === 'theme' ? theme : key === 'place' ? place : gender;
  const menu = choice.closest<HTMLDetailsElement>('[data-person-filter]')!;
  select.value = choice.value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  // Filtering writes the options again, so the focus has to return to the chosen one.
  if (browsing)
    menu.querySelector<HTMLInputElement>('[data-person-filter-choice]:checked')?.focus();
  else closeFilterMenu(menu);
});
root.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.hasAttribute('data-person-page-current')) {
    const hadFocus = document.activeElement === input;
    page = Math.max(1, Math.floor(Number(input.value) || 1));
    render();
    // Enter in the field redraws the pagination, so the new field gets the focus; leaving the
    // field with Tab keeps the focus where the user moved it.
    if (hadFocus) {
      el('[data-result-status]').scrollIntoView({ block: 'start' });
      root
        .querySelector<HTMLInputElement>('[data-person-page-current]')
        ?.focus({ preventScroll: true });
    }
  }
});
root.addEventListener('keydown', (event) => {
  if (
    event.key === 'Enter' &&
    (event.target as HTMLElement).hasAttribute('data-person-page-current')
  ) {
    event.preventDefault();
    (event.target as HTMLInputElement).dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
});
let filtersCollapsed = false;
const collapseButton = el<HTMLButtonElement>('[data-person-filter-collapse]');
function syncFilterCollapse() {
  el('.people-workspace').classList.toggle('filters-collapsed', filtersCollapsed);
  collapseButton.setAttribute('aria-expanded', String(!filtersCollapsed));
  const label = ui[filtersCollapsed ? 'map.expandFilters' : 'map.collapseFilters'][language()];
  collapseButton.setAttribute('aria-label', label);
  collapseButton.dataset.tooltip = label;
  el('[data-filter-collapse-label]').textContent = t().filtersTitle;
}
collapseButton.addEventListener('click', () => {
  filtersCollapsed = !filtersCollapsed;
  syncFilterCollapse();
});
window.addEventListener('ui-language-change', syncFilterCollapse);
syncFilterCollapse();
el<HTMLFormElement>('.people-filter-form').addEventListener('submit', (event) =>
  event.preventDefault(),
);
root.addEventListener(
  'toggle',
  (event) => {
    const details = event.target as HTMLDetailsElement;
    if (!details.matches('[data-detail]')) return;
    const id = details.dataset.detail!,
      profile = peopleById.get(id)!;
    details
      .closest('.person-row')
      ?.querySelector('[data-open-person]')
      ?.setAttribute('aria-expanded', String(details.open));
    if (details.open) {
      expanded.add(id);
      details.querySelector('[data-detail-content]')!.innerHTML = detailsBody(profile);
      void refreshExcerpts();
    } else expanded.delete(id);
  },
  true,
);
// Downloads the filtered people as a CSV file.
function exportCsv() {
  const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`,
    citation =
      'Reinsone, Sanita; Kaščejeva, Simona; Spektors, Andrejs and Pakalns, Guntis (2025). Latvian Folk Legend Corpus of LPT (in Latvian). CLARIN-LV. https://hdl.handle.net/20.500.12574/147; Teikas. LU Digitālo humanitāro zinātņu centrs. https://dhc.lu.lv/teikas/';
  const rows = [
    ['id', 'name', 'role', 'gender', 'legend_count', 'matching_legend_count', 'notes', 'citation'],
    ...filtered.map((p) => [
      p.id,
      p.name,
      p.role,
      p.gender,
      p.ids.length,
      personMatch(p).records.length,
      p.notes,
      citation,
    ]),
  ];
  const url = URL.createObjectURL(
      new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    ),
    a = document.createElement('a');
  a.href = url;
  a.download = 'teikas-personas.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
root.addEventListener('click', async (event) => {
  const origin = event.target as HTMLElement;
  // Blank row space and metadata expand the preview; nested controls retain
  // their own actions, and selecting text must not unexpectedly close it.
  const row = origin.closest('.person-row');
  if (
    row &&
    !origin.closest('a,button,input,select,textarea,label,details') &&
    !window.getSelection()?.toString()
  ) {
    const details = row.querySelector<HTMLDetailsElement>('[data-detail]')!;
    details.open = !details.open;
    return;
  }
  const target = origin.closest<HTMLElement>('button,a');
  if (!target) return;
  if (target.hasAttribute('data-filter-toggle')) {
    mobileFiltersOpen = !mobileFiltersOpen;
    updateFilterDrawer();
  }
  if (target.hasAttribute('data-person-column')) {
    const field = target.dataset.personColumn!,
      asc = field === 'count' ? 'count-asc' : field,
      desc = field === 'count' ? 'count' : `${field}-desc`;
    sort.value = sort.value === asc ? desc : asc;
    page = 1;
    render();
    el<HTMLButtonElement>(`[data-person-column="${field}"]`).focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-person-sort-direction')) {
    sort.value =
      sort.value === 'count'
        ? 'count-asc'
        : sort.value === 'count-asc'
          ? 'count'
          : sort.value.endsWith('-desc')
            ? sort.value.slice(0, -5)
            : `${sort.value}-desc`;
    page = 1;
    render();
  }
  if (target.hasAttribute('data-person-sort')) {
    sort.value = target.dataset.personSort!;
    el<HTMLDetailsElement>('[data-person-sort-menu]').open = false;
    page = 1;
    render();
  }
  if (target.hasAttribute('data-role')) {
    role = target.dataset.role!;
    changed();
  }
  if (target.hasAttribute('data-view')) {
    view = target.dataset.view!;
    render();
  }
  if (target.hasAttribute('data-reset')) clear();
  if (target.dataset.removeScope) {
    if (target.dataset.removeScope === 'person') focusId = '';
    else {
      selection.clear();
      selectionOnly = false;
    }
    page = 1;
    render();
    query.focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-page')) {
    page = Number(target.dataset.page);
    render();
    el('[data-result-status]').scrollIntoView({ block: 'start' });
    root
      .querySelector<HTMLInputElement>('[data-person-page-current]')
      ?.focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-retry-excerpts')) void refreshExcerpts();
  if (
    target.hasAttribute('data-open-person') &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  ) {
    event.preventDefault();
    const id = target.dataset.openPerson!,
      details = root.querySelector<HTMLDetailsElement>(`[data-detail="${id}"]`)!;
    details.open = !details.open;
  }
  if (target.hasAttribute('data-save')) {
    const id = target.dataset.save!,
      previous = saved,
      add = !saved.has(id);
    saved = readSaved();
    add ? saved.add(id) : saved.delete(id);
    try {
      localStorage.setItem('teikas-person-saved', JSON.stringify([...saved]));
      page = 1;
      render();
      root.querySelector<HTMLElement>(`[data-save="${id}"]`)?.focus({ preventScroll: true });
    } catch {
      saved = previous;
      say(t().storageFailed);
    }
  }
  if (target.hasAttribute('data-copy-link')) {
    // With 'pinned only' the address bar holds ?saved=1, which depends on this browser's own pins,
    // so the link to share is the one with the IDs.
    const link = savedOnly.checked
      ? sharedPersonSelectionUrl(
          location.href,
          filtered.map((p) => p.id),
        )
      : location.href;
    try {
      await navigator.clipboard.writeText(link);
      say(t().copied);
    } catch {
      say(t().copyFailedField, link);
    }
  }
  if (target.hasAttribute('data-export')) {
    el<HTMLDetailsElement>('[data-person-download]').open = false;
    exportCsv();
  }
});
const reloadSaved = () => {
  const next = readSaved();
  if (next.size === saved.size && [...next].every((id) => saved.has(id))) return;
  saved = next;
  render();
};
window.addEventListener('storage', (event) => {
  if (event.key === 'teikas-person-saved') reloadSaved();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) reloadSaved();
});
window.addEventListener('ui-language-change', translate);
populateFilters();
choose(theme, params.get('theme') || '');
choose(place, params.get('place') || '');
translate();
if (focusId) void refreshExcerpts();
