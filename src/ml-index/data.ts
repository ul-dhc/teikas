// Data of the Overview tab. Built once when the site is built and embedded in dati/.
import { browseRecords, legendsById, resolveLegend } from '../lib/data';
export const topics = [...new Set(browseRecords.map((record) => record.volume))]
  .sort()
  .map((volume) => ({
    id: volume,
    lv: `${volume}. sējums`,
    de: `Band ${volume}`,
    en: `Volume ${volume}`,
  }));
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
    const resolved = resolveLegend(legend);
    return {
      id: record.id,
      sourceTextId: record.id,
      county: record.place,
      collector: record.collector,
      collectorId: record.collectorId,
      narrator: record.narrator,
      narratorId: record.narratorId,
      year: record.year,
      place: record.place,
      titleLv: record.titleLv,
      titleDe: record.titleDe,
      excerptLv: record.excerptLv,
      excerptDe: record.excerptDe,
      translated: !!legend.text.de,
      translatedEn: !!legend.text.en?.trim(),
      archiveSignature: '',
      sourceUrl: resolved.primarySources[0]?.source.url || '',
    };
  }),
}));
