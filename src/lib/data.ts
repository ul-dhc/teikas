// The catalogue: tales, people, places and sources from teikas_json/, loaded and linked
// when the site is built. Almost every page takes its data from here.
import { normalizeDisplayDashes } from './typography.js';
import { formatPersonName } from './person-names.js';
import { joinLabelParts, yearInMetadata } from './citation.js';
import legendsRaw from '../../teikas_json/legends.json';
import collectorsRaw from '../../teikas_json/collectors.json';
import narratorsRaw from '../../teikas_json/narrators.json';
import placesRaw from '../../teikas_json/places.json';
import sourcesRaw from '../../teikas_json/sources.json';
import linksRaw from '../../teikas_json/legend-sources.json';
import manifestRaw from '../../teikas_json/dataset-manifest.json';

export type Localized = { lv: string | null; de: string | null; en?: string | null };
export type Legend = {
  id: string;
  volume: string;
  chapter: Localized;
  title: Localized;
  text: Localized;
  collectorId: string;
  narratorId: string | null;
  placeId: string | null;
  originalMetadata: string | null;
  comments: string | null;
  notes: string | null;
  originalCoordinates: { latitude: number; longitude: number } | null;
  primarySourceRaw: string | null;
  secondarySourceRaw: string | null;
};
type Person = {
  id: string;
  fullName: string;
  gender: string | null;
  notes: string | null;
  legendCount: number;
};
type Place = {
  id: string;
  name: string;
  coordinates: { latitude: number; longitude: number } | null;
  coordinateStatus: string | null;
  coordinateVariantsRaw: string | null;
  notes: string | null;
  legendCount: number;
};
type Source = {
  id: string;
  code: string | null;
  title: string | null;
  authorsRaw: string | null;
  category: string | null;
  categoryOriginal: string | null;
  year: string | null;
  publisher: string | null;
  publicationPlace: string | null;
  url: string | null;
  originalLabel: string | null;
  notes: string | null;
  relationCount: number;
};
type LegendSource = {
  id: string;
  legendId: string;
  sourceId: string;
  role: string;
  rawCitation: string | null;
  mappingStatus: string | null;
  notes: string | null;
};

// The two roles, in the wording shown on the person pages.
const COLLECTOR_TYPE = 'Pierakstītājs';
const NARRATOR_TYPE = 'Teicējs';

// Stops the build on a missing or repeated id.
function indexById<T extends { id: string }>(records: T[], label: string): Map<string, T> {
  const map = new Map<string, T>();
  for (const record of records) {
    if (typeof record.id !== 'string' || !record.id || map.has(record.id))
      throw new Error(`Invalid or duplicate ${label} ID: ${record.id}`);
    map.set(record.id, record);
  }
  return map;
}

export const legends = normalizeDisplayDashes(legendsRaw) as Legend[];
export const collectors = normalizeDisplayDashes(collectorsRaw) as Person[];
export const narrators = normalizeDisplayDashes(narratorsRaw) as Person[];
export const places = normalizeDisplayDashes(placesRaw) as Place[];
export const sources = normalizeDisplayDashes(sourcesRaw) as Source[];
export const legendSources = normalizeDisplayDashes(linksRaw) as LegendSource[];
export const manifest = manifestRaw;

export const legendsById = indexById(legends, 'legend');
export const collectorsById = indexById(collectors, 'collector');
export const narratorsById = indexById(narrators, 'narrator');
export const placesById = indexById(places, 'place');
export const sourcesById = indexById(sources, 'source');

const linksByLegend = new Map<string, LegendSource[]>();
for (const link of legendSources) {
  if (!legendsById.has(link.legendId) || !sourcesById.has(link.sourceId))
    throw new Error(`Broken source relation: ${link.id}`);
  const list = linksByLegend.get(link.legendId) ?? [];
  list.push(link);
  linksByLegend.set(link.legendId, list);
}

// A tale together with its collector, narrator, place and sources.
export function resolveLegend(legend: Legend) {
  const relations = (linksByLegend.get(legend.id) ?? []).map((relation) => ({
    relation,
    source: sourcesById.get(relation.sourceId)!,
  }));
  return {
    legend,
    collector: collectorsById.get(legend.collectorId) ?? null,
    narrator: legend.narratorId ? (narratorsById.get(legend.narratorId) ?? null) : null,
    place: legend.placeId ? (placesById.get(legend.placeId) ?? null) : null,
    primarySources: relations.filter(({ relation }) => relation.role === 'primary'),
    secondarySources: relations.filter(({ relation }) => relation.role !== 'primary'),
  };
}

export function sourceLabel(source: Source): string {
  return (
    joinLabelParts([
      source.authorsRaw,
      source.title,
      source.publicationPlace,
      source.publisher,
      source.year,
    ]) ||
    source.originalLabel ||
    source.code ||
    'Nav norādīts'
  );
}

// Year of recording: from the tale's own metadata, otherwise from its source.
export function legendYear(legend: Legend): string {
  const year = yearInMetadata(legend.originalMetadata);
  if (year) return year;
  const relation = (linksByLegend.get(legend.id) ?? [])
    .map((link) => sourcesById.get(link.sourceId))
    .find((source) => source?.year);
  return relation?.year ?? '';
}

export function displayPersonName(person: Person | null | undefined): string {
  const name = person?.fullName?.trim() ?? '';
  return /^(nezināms|unknown|unbekannt)$/iu.test(name) ? '' : formatPersonName(name);
}

// The source form "Surname, Name" for sorting and search; empty for the placeholder of an unknown person.
export const catalogueName = (person: Person | null | undefined): string =>
  displayPersonName(person) ? person!.fullName : '';

function excerpt(value: string | null, length = 420): string {
  if (!value) return '';
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length).trimEnd()}…` : clean;
}

// The short form of every tale that lists and filters work with.
export const browseRecords = legends.map((legend) => ({
  id: legend.id,
  volume: legend.volume,
  chapterLv: legend.chapter.lv ?? '',
  chapterDe: legend.chapter.de ?? '',
  placeId: legend.placeId ?? '',
  collectorId: legend.collectorId ?? '',
  narratorId: legend.narratorId ?? '',
  titleLv: legend.title.lv ?? '',
  titleDe: legend.title.de ?? '',
  place: legend.placeId ? (placesById.get(legend.placeId)?.name ?? '') : '',
  collector: displayPersonName(collectorsById.get(legend.collectorId)),
  narrator: legend.narratorId ? displayPersonName(narratorsById.get(legend.narratorId)) : '',
  collectorSort: catalogueName(collectorsById.get(legend.collectorId)),
  narratorSort: legend.narratorId ? catalogueName(narratorsById.get(legend.narratorId)) : '',
  year: legendYear(legend),
  excerptLv: excerpt(legend.text.lv),
  excerptDe: excerpt(legend.text.de),
}));

// Person profiles derive relationships from browseRecords once, without serialized statistics.
export const browsePersons = [
  ...narrators.map((person) => ({
    id: person.id,
    fullname: formatPersonName(person.fullName),
    sortname: person.fullName,
    gender: person.gender,
    notes: person.notes ?? '',
    unknown: !displayPersonName(person),
    type: NARRATOR_TYPE,
  })),
  ...collectors.map((person) => ({
    id: person.id,
    fullname: formatPersonName(person.fullName),
    sortname: person.fullName,
    gender: person.gender,
    notes: person.notes ?? '',
    unknown: !displayPersonName(person),
    type: COLLECTOR_TYPE,
  })),
];

// "Legend of the day": all tales in one fixed order in which two neighbours never share
// a chapter (also across the point where the order starts again).
const dailyTheme = (legend: Legend) => legend.chapter.lv?.trim() || '__unknown__';
const dailyThemeGroups = [
  ...legends.reduce((groups, legend) => {
    const theme = dailyTheme(legend),
      group = groups.get(theme) ?? [];
    group.push(legend);
    groups.set(theme, group);
    return groups;
  }, new Map<string, Legend[]>()),
].map(([theme, records]) => ({ theme, records, cursor: 0 }));

export const dailyLegends: Legend[] = [];
let previousDailyTheme = '';
while (dailyLegends.length < legends.length) {
  const nextGroup = dailyThemeGroups
    .filter((group) => group.cursor < group.records.length && group.theme !== previousDailyTheme)
    .sort(
      (first, second) =>
        second.records.length - second.cursor - (first.records.length - first.cursor) ||
        first.theme.localeCompare(second.theme, 'lv'),
    )[0];
  if (!nextGroup)
    throw new Error('Unable to create a daily legend sequence without adjacent matching themes.');
  dailyLegends.push(nextGroup.records[nextGroup.cursor++]);
  previousDailyTheme = nextGroup.theme;
}
if (dailyTheme(dailyLegends[0]) === dailyTheme(dailyLegends.at(-1)!))
  throw new Error('Daily legend sequence repeats a theme at its cycle boundary.');

const browseRecordsById = new Map(browseRecords.map((record) => [record.id, record]));
export const dailyBrowseRecords = dailyLegends.map((legend) => browseRecordsById.get(legend.id)!);

export const volumes = [...new Set(legends.map((legend) => legend.volume))].sort((a, b) =>
  a.localeCompare(b, 'lv', { numeric: true }),
);
export const chapters = [
  ...new Set(
    legends.map((legend) => legend.chapter.lv).filter((value): value is string => Boolean(value)),
  ),
].sort((a, b) => a.localeCompare(b, 'lv'));
