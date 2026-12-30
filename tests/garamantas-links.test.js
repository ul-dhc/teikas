import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const links = read('../src/data/garamantas-links.json');
const decisions = read('../src/data/garamantas-review.json');
const names = new Map(
  ['collectors', 'narrators'].flatMap((role) =>
    read(`../teikas_json/${role}.json`).map((p) => [p.id, p.fullName]),
  ),
);
const people = new Set(names.keys());
const legends = new Set(read('../teikas_json/legends.json').map((l) => l.id));
const pair = ({ personId, garamantasId }) => `${personId} ${garamantasId}`;
test('the published links are the accepted pairs of the review, and none of the rejected ones', () => {
  const published = Object.entries(links.persons).flatMap(([id, rows]) =>
    rows.map((row) => `${id} ${row.id}`),
  );
  assert.deepEqual([...published].sort(), decisions.accepted.map(pair).sort());
  assert.equal(new Set(published).size, published.length);
  for (const item of decisions.rejected) assert.ok(!published.includes(pair(item)), pair(item));
  assert.equal(links.reviewedAt, decisions.reviewedAt);
});
test('a reviewed pair still belongs to the person the reviewer saw', () => {
  // The IDs of the corpus are numbers. If a person is added and the IDs are numbered again, every link
  // would sit on a neighbour; the name of the person at the time of the review shows it.
  for (const item of [...decisions.accepted, ...decisions.rejected])
    assert.equal(names.get(item.personId), item.corpusName, item.personId);
});
test('published people links exclude the rejected identities and retain evidence', () => {
  const rejected = new Set(decisions.rejected.map((item) => item.garamantasId));
  assert.equal(rejected.size, 3);
  for (const [id, rows] of Object.entries(links.persons)) {
    assert.ok(people.has(id));
    for (const row of rows) {
      assert.equal(rejected.has(row.id), false);
      assert.equal(row.url, `https://garamantas.lv/lv/person/${row.id}`);
      assert.ok(row.evidence.lv && row.evidence.de && row.evidence.en && row.evidenceSource);
    }
  }
  assert.equal(links.persons['collector-0650'][0].id, '868698');
  assert.equal(links.persons['collector-0126'][0].id, '872339');
});
test('manuscript pages include corrected starts and ordered continuations', () => {
  for (const [id, rows] of Object.entries(links.manuscripts)) {
    assert.ok(legends.has(id));
    assert.equal(rows[0].role, 'start');
    assert.equal(new Set(rows.map((r) => r.fileId)).size, rows.length);
    for (const row of rows) assert.equal(row.url, `https://garamantas.lv/lv/file/${row.fileId}`);
  }
  assert.equal(links.manuscripts['131001110'][0].fileId, '961611');
  assert.deepEqual(
    links.manuscripts['150111039'].map((r) => r.fileId),
    ['904988', '904989'],
  );
});
test('built legend pages publish profile and manuscript links, including continuations', () => {
  const page = readFileSync(
    new URL('../build/teksti/140206008/index.html', import.meta.url),
    'utf8',
  );
  for (const value of [
    '/lv/person/868698',
    'Personas profils garamantas.lv',
    'contact-round',
    '/lv/file/904998',
    '/lv/file/904999',
    'Turpinājums garamantas.lv',
  ])
    assert.ok(page.includes(value));
  for (const [id, rejected] of [
    ['140205010', '870194'],
    ['130301002', '1358160'],
    ['140105005', '872474'],
  ]) {
    assert.ok(
      !readFileSync(new URL(`../build/teksti/${id}/index.html`, import.meta.url), 'utf8').includes(
        `/lv/person/${rejected}`,
      ),
    );
  }
});
