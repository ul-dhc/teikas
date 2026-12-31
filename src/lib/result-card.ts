// One tale in the list of texts (teksti/): the HTML of its row, written as a string.
//
// The browser draws the rows when the data of all texts has been read. The build draws the first
// rows with this same code, so the page does not start empty (see "First frame" in
// pages/teksti/index.astro). A change to a row is made here, once, and shows in both.
import { legendDataHref } from './legend-context.js';

export type TextRecord = {
  id: string;
  volume: string;
  chapterLv: string;
  chapterDe: string;
  titleLv: string;
  titleDe: string;
  placeId: string;
  place: string;
  collectorId: string;
  collector: string;
  narratorId: string;
  narrator: string;
  collectorSort: string;
  narratorSort: string;
  year: string;
  excerptLv: string;
  excerptDe: string;
};
export type SearchText = { lv: string; de: string; metadata?: string };
export type Translate = (key: string, values?: Record<string, string | number>) => string;

// Everything a row depends on besides its record.
export type RowContext = {
  base: string; // BASE_URL of the site, ending with "/"
  tr: Translate;
  mode: string; // language of the texts: 'lv', 'de' or 'parallel'
  view: string; // 'list' or 'grid'
  terms: string[]; // the searched words, folded (see fold)
  searchIndex: Map<string, SearchText> | null; // the full texts, once a search has needed them
};
// What differs from one row to the next.
export type RowState = { pinned: boolean; expanded: boolean };

export const defaultPageSize = 20;

export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[c]!,
  );
// Lower case, without diacritics: the form in which words are compared.
export const fold = (s: string) =>
  s
    .toLocaleLowerCase('lv')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// Wraps the found words in <mark>, ignoring case and diacritics.
export function marked(value: string, terms: string[]) {
  if (!terms.length) return esc(value);
  let normalized = '',
    starts: number[] = [],
    ends: number[] = [];
  for (let i = 0; i < value.length;) {
    const char = String.fromCodePoint(value.codePointAt(i)!),
      next = i + char.length,
      part = fold(char);
    for (const unit of part) {
      normalized += unit;
      starts.push(i);
      ends.push(next);
    }
    i = next;
  }
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let from = 0,
      at = -1;
    while ((at = normalized.indexOf(term, from)) >= 0) {
      ranges.push([starts[at], ends[at + term.length - 1]]);
      from = at + Math.max(1, term.length);
    }
  }
  if (!ranges.length) return esc(value);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = ranges.reduce<[number, number][]>((all, range) => {
    const last = all.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else all.push([...range]);
    return all;
  }, []);
  let html = '',
    cursor = 0;
  for (const [start, end] of merged) {
    html += esc(value.slice(cursor, start)) + `<mark>${esc(value.slice(start, end))}</mark>`;
    cursor = end;
  }
  return html + esc(value.slice(cursor));
}

// Excerpt around the first found word, so the match is visible.
function contextual(
  value: string,
  terms: string[],
  fallback: string,
  expanded = false,
  limitOverride?: number,
) {
  const clean = (value || fallback).replace(/\s+/g, ' ').trim(),
    limit = limitOverride ?? (expanded ? 900 : 260),
    folded = fold(clean),
    term = terms.find((item) => folded.includes(item)) || '';
  if (!term) return clean.slice(0, limit) + (clean.length > limit ? '…' : '');
  const at = folded.indexOf(term),
    before = Math.min(expanded ? 260 : 90, Math.round(limit * 0.38)),
    after = Math.max(50, limit - before - term.length);
  let start = Math.max(0, at - before),
    end = Math.min(clean.length, at + term.length + after);
  if (start) {
    const space = clean.indexOf(' ', start);
    start = space < 0 ? start : space + 1;
  }
  if (end < clean.length) {
    const space = clean.lastIndexOf(' ', end);
    end = space < 0 ? end : space;
  }
  return `${start ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

function title(r: TextRecord, { mode, terms }: RowContext) {
  return mode === 'lv'
    ? marked(r.titleLv || 'Bez nosaukuma', terms)
    : mode === 'de'
      ? `<span lang="de">${marked(r.titleDe || 'Ohne Titel', terms)}</span>`
      : `${marked(r.titleLv || 'Bez nosaukuma', terms)}<small lang="de">${marked(r.titleDe || 'Nav norādīts', terms)}</small>`;
}

function excerpt(r: TextRecord, { mode, view, terms, searchIndex }: RowContext, expanded: boolean) {
  const full = searchIndex?.get(r.id),
    lvText = full?.lv || '',
    deText = full?.de || '',
    parallel = mode === 'parallel',
    parallelLimit = parallel && view === 'list' ? (expanded ? 380 : 145) : undefined,
    lv =
      expanded && view === 'grid'
        ? lvText || r.excerptLv
        : contextual(lvText, terms, r.excerptLv, expanded, parallelLimit),
    de =
      expanded && view === 'grid'
        ? deText || r.excerptDe
        : contextual(deText, terms, r.excerptDe, expanded, parallelLimit),
    lvHit = terms.some((term) => fold(`${r.titleLv} ${lvText}`).includes(term)),
    deHit = terms.some((term) => fold(`${r.titleDe} ${deText}`).includes(term));
  if (parallel)
    return `<span>${marked(lv, terms)}</span><span class="excerpt-de" lang="de">${marked(de, terms)}</span>`;
  if (mode === 'de' || (deHit && !lvHit))
    return `<span class="excerpt-de" lang="de">${marked(de, terms)}</span>`;
  return marked(lv, terms);
}

// Links under the title: map, related texts, overview.
function contextActions(r: TextRecord, { base, tr }: RowContext) {
  const mapParams = new URLSearchParams({ legend: r.id });
  if (r.placeId) mapParams.set('selectedPlace', r.placeId);
  const actions = [
    { href: `${base}karte/?${mapParams}`, icon: 'map-pin', key: 'nav.map' },
    { href: legendDataHref(base, r, 'network'), icon: 'network', key: 'themes.network' },
    {
      href: legendDataHref(base, r, 'overview'),
      icon: 'chart-no-axes-column',
      key: 'themes.overview',
    },
  ];
  const links = actions
    .map(
      ({ href, icon, key }) =>
        `<a href="${esc(href)}" aria-label="${esc(tr(key))}" data-tooltip="${esc(tr(key))}"><i data-lucide="${icon}" aria-hidden="true"></i></a>`,
    )
    .join('');
  return `<nav class="legend-context-actions" aria-label="${esc(r.titleLv || r.id)}">${links}</nav>`;
}

// The row of one tale, as an <li>.
export function resultCard(r: TextRecord, context: RowContext, state: RowState) {
  const { base, tr, mode, terms } = context,
    { pinned, expanded } = state,
    href = `${base}teksti/${r.id}/`,
    whereWhen = [r.place, r.year].filter(Boolean).join(', '),
    personMeta = (label: string, value: string) =>
      value
        ? `<span class="person-meta"><span class="meta-label">${esc(label)}:</span> <span class="meta-value">${marked(value.replace(/[.\s]+$/, ''), terms)}.</span></span>`
        : '',
    people = [
      personMeta(tr('meta.narrator'), r.narrator),
      personMeta(tr('meta.collector'), r.collector),
    ]
      .filter(Boolean)
      .join(' '),
    parallel = mode === 'parallel';
  return `<li class="result-card${pinned ? ' is-pinned' : ''}${expanded ? ' is-expanded' : ''}" data-id="${r.id}" data-href="${href}" tabindex="0" aria-expanded="${expanded}" aria-label="${esc(tr(expanded ? 'browser.collapse' : 'browser.expand'))}: ${esc(r.titleLv || r.id)}"><button class="pin-button" data-pin="${r.id}" aria-pressed="${pinned}" aria-label="${esc(tr(pinned ? 'browser.unpin' : 'browser.pin'))}"><i data-lucide="pin"></i></button><div class="result-id">${marked(r.id, terms)}</div><h2><a href="${href}" data-title-link>${title(r, context)}</a></h2>${contextActions(r, context)}<div class="result-excerpt${parallel ? ' is-parallel' : ''}">${excerpt(r, context, expanded)}</div><div class="result-narrator${r.narrator ? '' : ' is-empty'}">${marked(r.narrator || '–', terms)}</div><div class="result-collector${r.collector ? '' : ' is-empty'}">${marked(r.collector || '–', terms)}</div><div class="result-place${r.place ? '' : ' is-empty'}">${marked(r.place || '–', terms)}</div><div class="result-year${r.year ? '' : ' is-empty'}">${marked(r.year || '–', terms)}</div>${whereWhen ? `<div class="card-location">${marked(whereWhen, terms)}</div>` : ''}${people ? `<div class="card-people">${people}</div>` : ''}<div class="card-read-actions"><a class="read-full" href="${href}">${esc(tr('browser.readAll'))} <i data-lucide="arrow-right"></i></a><a class="read-full open-new" href="${href}" target="_blank" rel="noopener"><span>${esc(tr('browser.openNewWindow'))}</span><i data-lucide="external-link"></i></a></div></li>`;
}
