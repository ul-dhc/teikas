// The Network and the Overview tab of dati/ name the place, collector and narrator of every tale by
// the same ID, so a filter carries from one tab to the other unchanged, and two people with one name
// stay two people on both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flattenTypes } from '../src/lib/statistics.js';
import { embedded } from './built-data.js';

const network = embedded('build/dati/index.html', 'ml-data'),
  overview = embedded('build/dati/index.html', 'overview-data'),
  networkRows = new Map(flattenTypes(network.types).map((row) => [row.id, row])),
  overviewRows = flattenTypes(overview.types);

test('both tabs name the place, collector and narrator of every tale by the same ID', () => {
  assert.equal(overviewRows.length, networkRows.size);
  for (const row of overviewRows)
    for (const field of ['county', 'collector', 'narrator'])
      assert.equal(row[field], networkRows.get(row.id)[field], `${row.id} ${field}`);
});

test('every ID of the Overview has a name in its table, and the table holds IDs only', () => {
  for (const field of ['county', 'collector', 'narrator']) {
    const names = overview.metadataLabels[field],
      used = new Set(overviewRows.map((row) => row[field]).filter(Boolean));
    for (const id of used) assert.ok(names[id], `${field} ${id}`);
    assert.deepEqual(new Set(Object.keys(names)), used, `${field}: the table lists what is used`);
  }
});
