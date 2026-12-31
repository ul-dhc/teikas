// Who a text's collector or narrator is. Two people can share a display name, so the catalogue ID
// decides when the record has one; the name stands in only for a record without an ID.
// An empty name means no person.
function personIdentity(record, field) {
  return record[field] ? (record[`${field}Id`] ?? record[field]) : '';
}

// Address of the related-texts view on the data page.
export function legendDataHref(base, record, view) {
  const params = new URLSearchParams({ legend: record.id });
  return `${base}dati/?${params}#${view}`;
}

// For each known person of the text: that person's other texts (texts that share its collector
// or its narrator). The text itself is left out, so the drawing can show it once in the middle.
export function legendBranches(records, legendId) {
  const source = records.find((record) => record.id === legendId);
  if (!source) return [];
  return ['collector', 'narrator']
    .filter((field) => source[field] && source[field] !== '__unknown__')
    .map((field) => ({
      field,
      value: source[field],
      records: records.filter(
        (record) =>
          record.id !== legendId && personIdentity(record, field) === personIdentity(source, field),
      ),
    }));
}
// Numbers for the text's place in the collection: how many texts share its volume,
// chapter and subsection, and how many are related through people.
export function legendOverview(records, legendId) {
  const source = records.find((record) => record.id === legendId);
  if (!source) return null;
  const count = (predicate) => records.filter(predicate).length;
  return {
    source,
    volumeCount: count((record) => record.topic === source.topic),
    chapterCount: count((record) => record.id.slice(0, 4) === source.id.slice(0, 4)),
    subsectionCount: count((record) => record.id.slice(0, 6) === source.id.slice(0, 6)),
    relatedCount: new Set(
      legendBranches(records, legendId).flatMap((branch) =>
        branch.records.map((record) => record.id),
      ),
    ).size,
  };
}
