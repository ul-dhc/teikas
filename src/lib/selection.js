// A "selection" is a set of text ids carried in the address (?selection=...), for example
// when the map or the data page opens its results in the list of texts.
//
// The address has to stay short: the server refuses addresses of about 8000 characters ("URI Too
// Long"), and the 3272 texts the map shows at the start are about 8300 characters as a plain list.
//
// encodeSelection writes one of two forms:
//
//   compact  "n9.25gikq-2.7"     when every id is a number of the same length, as all text ids are
//   plain    "id,id,id"          for any other ids (they are written as they are)
//
// The compact form, read from left to right:
//   n9        the ids are numbers written with 9 digits (leading zeros are restored from this)
//   .         separates the runs
//   runs      the ids in ascending order, grouped into runs of consecutive numbers. A run is
//             "<gap>" for one id or "<gap>-<more>" for <more>+1 consecutive ids, both in base 36.
//             <gap> is how far the first id of the run is from the last id of the previous run;
//             for the first run it is counted from -1, so every gap is at least 1.
//   example   the ids 130101001, 130101002, 130101003 and 130101010 are "n9.25gikq-2.7":
//             a run of three starting at 130101001 (gap 130101002 = "25gikq", more 2), then the
//             id 130101010, which is 7 after the end of that run.
//
// This keeps any selection of the 3586 texts below about 4000 characters (the start view of the
// map is about 1800), and the address stays valid when texts are added, because it names ids,
// not positions in a list.
//
// decodeSelection reads both forms, and also the older plain lists with "first~last" ranges, so
// links that were shared before still work.

const MAX_DIGITS = 15; // longer numbers would not be exact integers in JavaScript
const COMPACT_FORM = /^n(\d{1,2})\.(.*)$/;
const RUN = /^([0-9a-z]{1,10})(?:-([0-9a-z]{1,10}))?$/;

export function encodeSelection(ids) {
  const sorted = [...new Set(ids)].sort();
  const digits = sorted[0]?.length;
  const allNumbers =
    sorted.length > 0 &&
    digits <= MAX_DIGITS &&
    sorted.every((id) => id.length === digits && /^\d+$/.test(id));
  return allNumbers ? `n${digits}.${encodeRuns(sorted)}` : sorted.join(',');
}

// Sorted ids (all numbers of the same length) as runs of consecutive numbers, joined by ".".
function encodeRuns(sorted) {
  const runs = [];
  let previousEnd = -1;
  for (let i = 0; i < sorted.length; i++) {
    const start = Number(sorted[i]);
    let end = start;
    while (i + 1 < sorted.length && Number(sorted[i + 1]) === end + 1) end = Number(sorted[++i]);
    const more = end > start ? `-${(end - start).toString(36)}` : '';
    runs.push((start - previousEnd).toString(36) + more);
    previousEnd = end;
  }
  return runs.join('.');
}

export function decodeSelection(value, records) {
  const compact = value.match(COMPACT_FORM);
  return compact
    ? decodeCompact(Number(compact[1]), compact[2], records)
    : decodePlain(value, records);
}

// The runs written by encodeRuns as [{ start, end }] in ascending order, or null when the text
// is not a well-formed list of runs.
function decodeRuns(text) {
  const runs = [];
  let previousEnd = -1;
  for (const token of text ? text.split('.') : []) {
    const match = token.match(RUN);
    if (!match) return null;
    const gap = parseInt(match[1], 36);
    const more = match[2] ? parseInt(match[2], 36) : 0;
    if (gap < 1 || (match[2] && more < 1)) return null;
    const start = previousEnd + gap;
    previousEnd += gap + more;
    if (!Number.isSafeInteger(previousEnd)) return null;
    runs.push({ start, end: previousEnd });
  }
  return runs;
}

// A run is expanded only over ids that really exist, by walking the existing ids once. The
// numbers of a run are never generated one by one, so a hostile address cannot make this loop
// over billions of numbers. A value that is not well formed selects nothing.
function decodeCompact(digits, text, records) {
  const runs = decodeRuns(text);
  if (!runs || digits < 1 || digits > MAX_DIGITS) return [];
  const existing = [...new Set(records.map((record) => record.id))]
    .filter((id) => id.length === digits && /^\d+$/.test(id))
    .sort();
  const selected = [];
  let run = 0;
  for (const id of existing) {
    const number = Number(id);
    while (run < runs.length && runs[run].end < number) run++;
    if (run === runs.length) break;
    if (number >= runs[run].start) selected.push(id);
  }
  return selected;
}

// The older form: ids separated by ",", with "first~last" for a run of consecutive ids.
function decodePlain(value, records) {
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

// Servers commonly reject addresses above about 8,000 characters. A long selection therefore goes after the "#",
// which the browser never sends; the limit leaves room for the other parameters. Short selections stay in the query.
const longestInQuery = 4000;
/** @param {string} url @param {string|null} value an encoded selection @returns {string} */
export function placeSelection(url, value) {
  if (value === null) return url;
  const [address, fragment = ''] = url.split('#'),
    part = `selection=${encodeURIComponent(value)}`;
  if (part.length > longestInQuery) return `${address}#${fragment ? fragment + '&' : ''}${part}`;
  return `${address}${address.includes('?') ? '&' : '?'}${part}${fragment ? '#' + fragment : ''}`;
}
/** @param {string} url @param {Iterable<string>} ids @returns {string} */
export const selectionHref = (url, ids) => placeSelection(url, encodeSelection(ids));
/** @param {{search:string,hash:string}} location @returns {string|null} */
export const readSelection = (location) =>
  new URLSearchParams(location.search).get('selection') ??
  new URLSearchParams(location.hash.slice(1)).get('selection');
// The data page keeps its open tab first in the fragment: #network&selection=…
/** @param {string} hash @returns {string} */
export const fragmentView = (hash) => hash.slice(1).split('&')[0];
// Changing only the fragment does not load the page again, and the skip link would replace the fragment.
export function watchSelection(changed = () => {}, win = window) {
  let current = readSelection(win.location);
  win.addEventListener('hashchange', () => {
    if (readSelection(win.location) !== current) changed();
  });
  win.document.querySelector('.skip-link')?.addEventListener('click', (event) => {
    const target = win.document.getElementById('saturs');
    if (!target || !new URLSearchParams(win.location.hash.slice(1)).has('selection')) return;
    event.preventDefault();
    target.tabIndex = -1;
    target.focus();
  });
  // Removes scope parameters from the address once the visitor has cleared them on the page.
  return (/** @type {string[]} */ ...names) => {
    const url = new URL(win.location.href);
    names.forEach((name) => url.searchParams.delete(name));
    if (names.includes('selection'))
      url.hash = url.hash
        .slice(1)
        .split('&')
        .filter((part) => !part.startsWith('selection='))
        .join('&');
    win.history.replaceState(win.history.state, '', url);
    current = readSelection(win.location);
  };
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
