// Map page: the side panel that opens when a place is chosen.
import { comparePersonNames } from '../lib/person-name-order.js';
import type { ChapterOption } from '../lib/chapter-options';
import type { LegendProperties, PlaceGeography } from './types';

export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );

// A shared coordinate is a display group; source place identities stay separate.
export const pointCoordinateKey = (coordinates: number[]) => coordinates.join(',');
// Records shown for a chosen place. `grouped` means several places share one point
// on the map and are shown together.
export function placeProfileSelection(
  placeId: string,
  places: { id: string; name: string }[],
  records: LegendProperties[],
  grouped: boolean,
) {
  const placeIds = new Set(grouped ? places.map((place) => place.id) : [placeId]);
  return {
    records: records.filter((record) => placeIds.has(record.placeId)),
    recordedPlaces: places.map((place) => {
      const legendIds = records
        .filter((record) => record.placeId === place.id)
        .map((record) => record.id);
      return { ...place, count: legendIds.length, legendIds };
    }),
  };
}

// Builds the panel's HTML: counts, location reliability, top themes, collectors,
// connections and a button to the list of texts. Values from data are escaped.
export function placeProfileMarkup(options: {
  name: string;
  records: LegendProperties[];
  href: string;
  tone: string;
  tr: (key: string, values?: Record<string, string | number>) => string;
  format: (count: number) => string;
  categoryColor: (record: LegendProperties) => string;
  english: boolean;
  // The chapter of a record: the theme of a legend. Chapters are told apart by ID, not by title.
  chapterOf: (record: LegendProperties) => ChapterOption | undefined;
  geography?: PlaceGeography;
  recordedPlaces?: { id: string; name: string; count: number; href: string }[];
  grouped?: boolean;
  connections?: number;
  networkRecords?: number;
  extra?: string;
}) {
  const { name, records, href, tone, format, categoryColor, english } = options;
  // Translations come from an external sheet; everything below is HTML.
  const tr = (key: string, values?: Record<string, string | number>) =>
    escapeHtml(options.tr(key, values));
  const themes = new Map<
    string,
    { chapter: ChapterOption; record: LegendProperties; count: number }
  >();
  const collectors = new Map<string, { name: string; count: number }>();
  const narrators = new Set<string>();
  for (const record of records) {
    const chapter = options.chapterOf(record);
    if (chapter) {
      const item = themes.get(chapter.id) || { chapter, record, count: 0 };
      item.count++;
      themes.set(chapter.id, item);
    }
    if (record.collectorId || record.collector) {
      const id = record.collectorId || record.collector;
      const item = collectors.get(id) || { name: record.collector || id, count: 0 };
      item.count++;
      collectors.set(id, item);
    }
    if (record.narratorId || record.narrator) narrators.add(record.narratorId || record.narrator);
  }
  const coordinateNote = options.recordedPlaces
    ? `<section class="network-profile-section place-coordinate-note"><h3>${tr('map.sharedCoordinatesTitle')}</h3><p class="map-panel-note">${tr(options.grouped ? 'map.sharedCoordinatesGrouped' : 'map.sharedCoordinatesSeparate')}</p><ul class="network-ranked">${options.recordedPlaces.map((place) => `<li>${place.count ? `<a href="${escapeHtml(place.href)}">${escapeHtml(place.name)}</a>` : `<span>${escapeHtml(place.name)}</span>`}<strong>${format(place.count)}</strong></li>`).join('')}</ul></section>`
    : '';
  const geo = options.geography;
  const geographyNote = geo
    ? `<section class="network-profile-section place-geography"><h3>${tr('map.locationStatus')}</h3><p class="place-location-notice">${geo.verification !== 'authority_matched' || geo.mapUncertainty?.kind === 'area' || geo.mapUncertainty?.kind === 'ambiguous' ? '<i data-lucide="circle-alert"></i>' : ''}<span>${tr('map.location.' + geo.displayStatus)}</span></p>${geo.mapUncertainty && geo.mapUncertainty.kind !== 'none' ? `<p class="map-panel-note">${tr('map.uncertaintyReason.' + geo.mapUncertainty.reason)}</p>` : ''}<p class="map-panel-note">${tr(geo.verification === 'authority_matched' ? 'map.authorityMatchedNote' : geo.displayStatus === 'historical' ? 'map.historicalLocationNote' : 'map.unresolvedLocationNote')}</p>${geo.authority ? `<p class="map-panel-note"><a href="${escapeHtml(geo.authority.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(geo.authority.name)} · ${geo.authority.id}</a> · ${escapeHtml(geo.authority.featureType)}</p>` : `<p class="map-panel-note">${tr('map.editorialCoordinateSource')}</p>${geo.nameEvidence?.length ? `<p class="map-panel-note"><a href="${escapeHtml(geo.nameEvidence[0].sourceUrl)}" target="_blank" rel="noopener">SSB · ${escapeHtml(geo.nameEvidence[0].name)} · ${escapeHtml(geo.nameEvidence[0].code)}</a></p>` : ''}`}<a class="context-help" href="${escapeHtml(options.href.split('teksti/')[0])}par-projektu/#dati">${tr('map.locationMethod')}</a></section>`
    : '';
  const stats = [
    ['map.legendCount', records.length],
    ['map.placeThemeCount', themes.size],
    ['map.narrators', narrators.size],
    ['map.collectors', collectors.size],
  ] as const;
  const ranked = [...themes.values()]
    .sort((a, b) => b.count - a.count || a.chapter.lv.localeCompare(b.chapter.lv, 'lv'))
    .slice(0, 5);
  const max = ranked[0]?.count || 1;
  const categories = ranked.length
    ? `<section class="network-profile-section"><h3>${tr('map.placeTopThemes')}</h3><ul class="network-category-chart">${ranked
        .map(
          ({ chapter, record, count }) =>
            `<li style="--category-tone:${categoryColor(record)};--category-share:${(count / max) * 100}%"><span class="network-category-name">${escapeHtml(english ? chapter.de : chapter.lv)}</span><strong>${format(count)}</strong><i class="network-category-track"><b></b></i></li>`,
        )
        .join('')}</ul></section>`
    : '';
  const people = collectors.size
    ? `<section class="network-profile-section"><h3>${tr('map.networkPlaceCollectors')}</h3><ul class="network-ranked">${[
        ...collectors.values(),
      ]
        .sort((a, b) => b.count - a.count || comparePersonNames(a.name, b.name))
        .map(
          (item) =>
            `<li><span>${escapeHtml(item.name)}</span><strong>${format(item.count)}</strong></li>`,
        )
        .join('')}</ul></section>`
    : '';
  const network =
    options.connections === undefined
      ? ''
      : `<section class="network-profile-section place-connections"><h3>${tr('map.connectedPlaces')}<strong>${format(options.connections)}</strong></h3>${options.networkRecords !== undefined && options.networkRecords !== records.length ? `<p class="map-panel-note">${tr('map.placeNetworkRecords', { count: format(options.networkRecords) })}</p>` : ''}${options.extra || ''}</section>`;
  return `<article class="place-profile network-profile" style="--profile-tone:${tone}"><button class="map-panel-close" type="button" aria-label="${tr('map.close')}"><i data-lucide="x"></i></button><header class="network-profile-header"><p class="map-panel-eyebrow"><i data-lucide="map-pin"></i>${tr('map.profile.place')}</p><h2>${escapeHtml(name)}</h2>${options.grouped && options.recordedPlaces ? `<p class="map-panel-note">${tr('map.sharedCoordinatesSummary', { count: format(options.recordedPlaces.length) })}</p>` : ''}<dl class="place-profile-stats">${stats.map(([key, count]) => `<div><dt>${tr(key)}</dt><dd>${format(count)}</dd></div>`).join('')}</dl></header>${geographyNote}${coordinateNote}${categories}${people}${network}<footer class="network-profile-footer"><a class="button place-browser-button" href="${escapeHtml(href)}"><span>${tr('map.openLegendBrowser')}</span><i data-lucide="arrow-right"></i></a></footer></article>`;
}
