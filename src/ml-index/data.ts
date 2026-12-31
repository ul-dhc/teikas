// Data of the Overview tab. Built once when the site is built and embedded in dati/.
import { browseRecords, legendsById } from '../lib/data';
import { entityOptions } from '../lib/entity-filter';
export const topics = [...new Set(browseRecords.map((record) => record.volume))]
  .sort()
  .map((volume) => ({
    id: volume,
    lv: `${volume}. sējums`,
    de: `Band ${volume}`,
    en: `Volume ${volume}`,
  }));
// The place, collector and narrator of a tale are told apart by ID, as on the Network tab; these tables
// give their names. Two with one name stay two.
const namesOf = (field: 'place' | 'collector' | 'narrator') =>
  Object.fromEntries(entityOptions(browseRecords, field).map((option) => [option.id, option.name]));
export const metadataLabels: Record<string, Record<string, string>> = {
  county: namesOf('place'),
  collector: namesOf('collector'),
  narrator: namesOf('narrator'),
};
const groups = new Map<string, typeof browseRecords>();
for (const record of browseRecords) {
  const id = JSON.stringify([record.volume, record.chapterLv]);
  const group = groups.get(id) || [];
  group.push(record);
  groups.set(id, group);
}
export const types = [...groups].map(([id, group]) => ({
  id,
  code: group[0].volume,
  lv: group[0].chapterLv || 'Bez nodaļas',
  de: group[0].chapterDe || group[0].chapterLv || 'Ohne Kapitel',
  en: group[0].chapterLv || 'Unclassified',
  topic: group[0].volume,
  records: group.map((record) => {
    const legend = legendsById.get(record.id)!;
    return {
      id: record.id,
      sourceTextId: record.id,
      // The ID of the place, collector and narrator; empty when the tale has none with a name.
      county: record.place ? record.placeId : '',
      collector: record.collector ? record.collectorId : '',
      narrator: record.narrator ? record.narratorId : '',
      year: record.year,
      titleLv: record.titleLv,
      titleDe: record.titleDe,
      excerptLv: record.excerptLv,
      excerptDe: record.excerptDe,
      translated: !!legend.text.de,
      translatedEn: !!legend.text.en?.trim(),
    };
  }),
}));
