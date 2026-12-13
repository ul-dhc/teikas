// Display typography is separate from the immutable archival JSON inputs.
/** @template T @param {T} value @returns {T} */
export function normalizeDisplayDashes(value) {
  if (typeof value === 'string') return /** @type {T} */ (value.replace(/\u2014/g, '–'));
  if (Array.isArray(value)) return /** @type {T} */ (value.map(normalizeDisplayDashes));
  if (value && typeof value === 'object')
    return /** @type {T} */ (
      Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, normalizeDisplayDashes(item)]),
      )
    );
  return value;
}
