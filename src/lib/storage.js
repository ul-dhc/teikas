// Reading or writing browser storage throws when site data is blocked, and writing also when the quota is full.
// Preferences are then not remembered, but the page must keep working. Use these helpers for every access.
/** @typedef {'localStorage'|'sessionStorage'} Area */
/** @param {string} key @param {string} [fallback] @param {Area} [area] @returns {string} */
export function readStored(key, fallback = '', area = 'localStorage') {
  try {
    return globalThis[area].getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
/** @param {string} key @param {string} value @param {Area} [area] @returns {boolean} whether the value was stored */
export function writeStored(key, value, area = 'localStorage') {
  try {
    globalThis[area].setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
// Pins: anything but a list of IDs counts as no pins.
/** @param {string} key @returns {Set<string>} */
export function readStoredIds(key) {
  try {
    const ids = JSON.parse(readStored(key, '[]'));
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}
/** @param {string} key @returns {'lv'|'de'|'parallel'} */
export function readStoredTextMode(key) {
  const mode = readStored(key);
  return mode === 'lv' || mode === 'de' ? mode : 'parallel';
}
