// A "selection" is a set of text ids carried in the address (?selection=...), for example
// when the map or the data page opens its results in the list of texts.
//
// encodeSelection writes runs of consecutive ids as "first~last" to keep the address short.
// decodeSelection expands such a run only over ids that really exist.
export function encodeSelection(ids) {
  const sorted = [...new Set(ids)].sort(),
    parts = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    let end = start;
    while (
      i + 1 < sorted.length &&
      /^\d+$/.test(end) &&
      sorted[i + 1].length === end.length &&
      Number(sorted[i + 1]) === Number(end) + 1
    )
      end = sorted[++i];
    parts.push(start === end ? start : `${start}~${end}`);
  }
  return parts.join(',');
}
export function decodeSelection(value, records) {
  const selected = new Set(),
    known = new Set(records.map((record) => record.id));
  for (const part of value.split(',').filter(Boolean)) {
    const match = part.match(/^(\d+)~(\d+)$/);
    if (match && match[1].length === match[2].length) {
      for (const id of known)
        if (id.length === match[1].length && id >= match[1] && id <= match[2]) selected.add(id);
    } else if (known.has(part.trim())) selected.add(part.trim());
  }
  return [...selected];
}

// A missing selection means the full dataset; an explicit empty/invalid one stays empty.
/**
 * @template {{id:string}} T
 * @param {T[]} records
 * @param {string|null|undefined} value
 * @returns {T[]}
 */
export function scopeRecordsToSelection(records, value) {
  if (value === null || value === undefined) return records;
  const ids = new Set(decodeSelection(value, records));
  return records.filter((record) => ids.has(record.id));
}
