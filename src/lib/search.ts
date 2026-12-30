// Full-text search of the list of texts.
import type { Legend } from './data';

// Makes matching ignore case, diacritics (ā = a), repeated spaces and invisible characters: a soft
// hyphen inside a word ("Fel\u00adder") is in some texts of the corpus and must not hide the word.
export const normalizeSearch = (value: string) =>
  value
    .toLocaleLowerCase('lv')
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u00ad\u200b\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
// The words and quoted phrases of the search field, as typed. Curly, German and French quotation
// marks count as quotes, because a phone keyboard writes „Reiz bija“. A quote that is not closed
// yet, or sits on a single word, is dropped: an unfinished phrase searches for its words.
export function splitSearchTerms(value: string): string[] {
  const terms: string[] = [];
  for (const match of value.replace(/[„“”«»]/g, '"').matchAll(/"([^"]+)"|(\S+)/g)) {
    const term = (match[1] ?? match[2]).replace(/"/g, ' ').replace(/\s+/g, ' ').trim();
    if (term && !terms.some((item) => normalizeSearch(item) === normalizeSearch(term)))
      terms.push(term);
  }
  return terms;
}
export type SearchText = { lv: string; de: string; metadata?: string };
type SearchRecord = {
  id: string;
  volume: string;
  place: string;
  narrator: string;
  collector: string;
  narratorSort?: string;
  collectorSort?: string;
  year: string;
  titleLv: string;
  chapterLv: string;
  titleDe: string;
  chapterDe: string;
};
// Extra searchable text of one tale: id, volume, comments, notes, sources and so on.
export function createSearchMetadata(legend: Legend, resolved: (string | null | undefined)[] = []) {
  return [
    legend.id,
    legend.volume,
    legend.originalMetadata,
    legend.comments,
    legend.notes,
    legend.primarySourceRaw,
    legend.secondarySourceRaw,
    ...resolved,
  ]
    .filter(Boolean)
    .join(' ');
}
// True if every search word occurs somewhere in the tale. `mode` limits the search to the
// Latvian ('lv') or German ('de') texts; anything else searches both.
export function matchesLegendSearch(
  record: SearchRecord,
  terms: string[],
  text: SearchText | undefined,
  mode: string,
) {
  if (!terms.length) return true;
  const common = [
    record.id,
    record.volume,
    record.place,
    record.narrator,
    record.collector,
    record.narratorSort,
    record.collectorSort,
    record.year,
    text?.metadata || '',
  ].join(' ');
  const lv = `${record.titleLv} ${record.chapterLv} ${text?.lv || ''}`;
  const de = `${record.titleDe} ${record.chapterDe} ${text?.de || ''}`;
  const haystack = normalizeSearch(
    `${common} ${mode === 'lv' ? lv : mode === 'de' ? de : `${lv} ${de}`}`,
  );
  return terms.every((term) => haystack.includes(term));
}
