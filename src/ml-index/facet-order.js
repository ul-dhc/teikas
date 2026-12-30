// Numbers and order of the facet lists in the overview, kept apart from the markup so that they can be tested.
import { comparePersonNames } from '../lib/person-name-order.js';
/**
 * A share with one decimal; a non-empty part below 0.1% is shown as "<0.1", never as 0.
 * @param {number} count @param {number} total @param {string} locale
 */
export function percentOf(count, total, locale) {
  const format = (/** @type {number} */ value) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  const value = total ? (count / total) * 100 : 0;
  return count > 0 && value < 0.1 ? `<${format(0.1)}` : format(value);
}
/**
 * Compares two facet rows in the chosen order; ties fall back to the alphabetical order.
 * @param {string} order count-desc, count-asc, name or code
 * @param {boolean} people the labels are person names, which sort by surname
 * @param {string} locale
 * @param {{count: number, label: string, code?: string}} a
 * @param {{count: number, label: string, code?: string}} b
 */
export function compareFacets(order, people, locale, a, b) {
  const alphabetical = () =>
    people
      ? comparePersonNames(a.label, b.label)
      : a.label.localeCompare(b.label, locale, { numeric: true });
  switch (order) {
    case 'name':
      return alphabetical();
    case 'code':
      return (a.code || '').localeCompare(b.code || '', locale, { numeric: true });
    case 'count-asc':
      return a.count - b.count || alphabetical();
    default:
      return b.count - a.count || alphabetical();
  }
}
