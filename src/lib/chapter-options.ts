// The theme filter of the list of texts: the chapters of the collection. A chapter is told apart
// by its four-digit ID (volume and chapter), never by its title: two chapters can share a title
// ("Nauda" in volumes 14 and 15), and then the label carries the chapter code ("Nauda (14.06)").
type ChapterSource = { id: string; volume: string; chapterLv: string; chapterDe?: string };
export type ChapterOption = { id: string; lv: string; de: string };

export const chapterId = (record: { id: string }) => record.id.slice(0, 4);

export function chapterOptions(records: ChapterSource[]): ChapterOption[] {
  const firstOfChapter = new Map<string, ChapterSource>(),
    chaptersWithTitle = new Map<string, number>();
  for (const record of records) {
    const id = chapterId(record);
    if (!record.chapterLv || firstOfChapter.has(id)) continue;
    firstOfChapter.set(id, record);
    chaptersWithTitle.set(record.chapterLv, (chaptersWithTitle.get(record.chapterLv) ?? 0) + 1);
  }
  return [...firstOfChapter]
    .map(([id, record]) => {
      const code =
        chaptersWithTitle.get(record.chapterLv)! > 1 ? ` (${record.volume}.${id.slice(2)})` : '';
      return {
        id,
        lv: record.chapterLv + code,
        de: (record.chapterDe || record.chapterLv) + code,
      };
    })
    .sort((a, b) => a.lv.localeCompare(b.lv, 'lv') || a.id.localeCompare(b.id));
}

// The chapter of a record, found by the record's ID. The map names its records one by one, and
// the name carries the chapter code where two chapters have the same title.
export function chapterLookup(records: ChapterSource[]) {
  const chapters = new Map(chapterOptions(records).map((option) => [option.id, option]));
  return (record: { id: string }) => chapters.get(chapterId(record));
}

// The chapters a ?theme= value stands for. The address carries chapter IDs. Older links carry the
// title, which stands for every chapter with that title. A value that names no chapter stays as it
// is: it matches no text, and its tag names it, instead of showing the whole collection.
export function chapterIdsForValue(value: string, records: ChapterSource[]): string[] {
  if (/^\d{4}$/.test(value)) return [value];
  const ids = new Set(
    records.filter((record) => record.chapterLv === value).map((record) => chapterId(record)),
  );
  return ids.size ? [...ids] : [value];
}
