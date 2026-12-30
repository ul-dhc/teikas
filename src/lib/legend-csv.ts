// The CSV of the selected tales on the data page: the Network and the Overview tab write the
// same columns, in the same order, from the same kind of row (the rows of network/data.ts).
import { csvText } from './csv';

// What the file needs of a row. The ids of the place, the collector, the narrator and the source
// stay next to their names, so that two people with one name can be told apart and the rows
// can be joined to the records of the site.
export type LegendCsvRow = {
  id: string;
  code: string;
  typeLv: string;
  typeDe: string;
  topic: string;
  titleLv: string;
  titleDe: string;
  county: string;
  place: string;
  collector: string;
  narrator: string;
  year: unknown;
  translated: boolean;
  archiveSignature: string;
  sourceUrl: string;
};

export const legendCsvColumns = [
  'record_id',
  'chapter_code',
  'chapter_lv',
  'chapter_de',
  'volume',
  'title_lv',
  'title_de',
  'place_id',
  'place',
  'source_id',
  'source',
  'collector_id',
  'collector',
  'narrator_id',
  'narrator',
  // The first year in the printed metadata, else the year of the source: an estimate.
  'year_estimate',
  'german_translation',
  // The line of the printed collection that describes the record.
  'original_metadata',
  'source_url',
  'record_url',
];

// `named` gives the display name of an id ("county" is the place, "place" the source).
export function legendCsv(
  rows: LegendCsvRow[],
  named: (field: string, value: string) => string,
  recordUrl: (id: string) => string,
) {
  return csvText([
    legendCsvColumns,
    ...rows.map((row) => [
      row.id,
      row.code,
      row.typeLv,
      row.typeDe,
      row.topic,
      row.titleLv,
      row.titleDe,
      row.county,
      named('county', row.county),
      row.place,
      named('place', row.place),
      row.collector,
      named('collector', row.collector),
      row.narrator,
      named('narrator', row.narrator),
      row.year,
      row.translated,
      row.archiveSignature,
      row.sourceUrl,
      recordUrl(row.id),
    ]),
  ]);
}
