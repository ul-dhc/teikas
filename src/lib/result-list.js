import { readStored, writeStored } from './storage.js';
// Previous and next on a text follow the result list only for a visitor who came from it. The list leaves the ID it
// opens; the text turns that into a mark on its own history entry, so reloading and going back keep the order.
const results = 'teikas-browse-results',
  opened = 'teikas-browse-opened';
/** An unfiltered random list has no order worth following. @param {{id:string,titleLv:string,titleDe:string}[]} rows @param {boolean} ordered */
export const storeResults = (rows, ordered) =>
  writeStored(
    results,
    JSON.stringify(
      ordered ? rows.map(({ id, titleLv, titleDe }) => ({ id, titleLv, titleDe })) : [],
    ),
    'sessionStorage',
  );
/** @returns {{id:string,titleLv:string,titleDe:string}[]} */
export function readResults() {
  try {
    const rows = JSON.parse(readStored(results, '[]', 'sessionStorage'));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
/** @param {string} id */
export const followResults = (id) => writeStored(opened, id, 'sessionStorage');
/** @param {string} id @returns {boolean} */
export function openedFromResults(id) {
  if (history.state?.fromResults) return true;
  const followed = readStored(opened, '', 'sessionStorage') === id;
  writeStored(opened, '', 'sessionStorage');
  if (followed) history.replaceState({ ...history.state, fromResults: true }, '');
  return followed;
}
