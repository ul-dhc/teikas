// The site shows "Name Surname" but must sort people by surname. This file maps a shown
// name back to the catalogue form "Surname, Name" and compares by that.
import collectors from '../../teikas_json/collectors.json' with { type: 'json' };
import narrators from '../../teikas_json/narrators.json' with { type: 'json' };
import { formatPersonName } from './person-names.js';

const originalNames = new Map(
  [...collectors, ...narrators].map((person) => [
    formatPersonName(person.fullName),
    person.fullName,
  ]),
);

/** Accept either display names or original names (including old filter links). */
export const personSortName = (name) => originalNames.get(name) ?? name;
export const comparePersonNames = (first, second) =>
  personSortName(first).localeCompare(personSortName(second), 'lv', { numeric: true });
