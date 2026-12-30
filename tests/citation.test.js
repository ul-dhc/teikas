import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joinLabelParts, yearInMetadata } from '../src/lib/citation.js';

test('the year is the first year of the metadata, before the citation of the collection', () => {
  assert.equal(
    yearInMetadata('Naudīšnieks Naudītē "Balss" 1888. g. nr. 40, LP, VII, I, 991, 1.'),
    '1888',
  );
  assert.equal(
    yearInMetadata('M. Šimiņš Bruknā. Etn. I, 1891, 85. LP VII, II, 50, 1, 4a.'),
    '1891',
  );
  assert.equal(yearInMetadata('Etn. 1892, II, 160, 2. LP, VII, II, 325, 1.'), '1892');
  assert.equal(yearInMetadata(''), '');
  assert.equal(yearInMetadata(null), '');
});

test('a page number after "LP" is not a year (legend 132101046)', () => {
  assert.equal(yearInMetadata('Andrejs Lindē no Edas Oškalnes. LP, VII, 1754, 5.'), '');
  // A year written before the citation still counts.
  assert.equal(yearInMetadata('Lindē, 1894. g. LP, VII, 1754, 5.'), '1894');
});

test('no tale of the corpus gets a page number as its year', () => {
  const legends = JSON.parse(readFileSync('teikas_json/legends.json', 'utf8'));
  const wrong = legends.filter(({ originalMetadata }) => {
    const year = yearInMetadata(originalMetadata);
    return year && !(originalMetadata ?? '').split(/\bLP\b/)[0].includes(year);
  });
  assert.deepEqual(wrong, []);
  const lindes = legends.find(({ id }) => id === '132101046');
  assert.equal(yearInMetadata(lindes.originalMetadata), '');
});

test('the parts of a source label are separated by one full stop', () => {
  assert.equal(
    joinLabelParts([
      'Lerhis-Puškaitis, A.',
      '"Latviešu tautas teikas un pasakas" 7. sējuma II daļa',
    ]),
    'Lerhis-Puškaitis, A. "Latviešu tautas teikas un pasakas" 7. sējuma II daļa',
  );
  assert.equal(joinLabelParts(['Autors', 'Nosaukums', null, '1925']), 'Autors. Nosaukums. 1925');
  assert.equal(joinLabelParts(['Ko jau?', 'Rīga']), 'Ko jau? Rīga');
  assert.equal(joinLabelParts([null, '', undefined]), '');
  assert.equal(joinLabelParts(['Viens']), 'Viens');
});

test('no source label of the corpus has a doubled full stop', () => {
  const sources = JSON.parse(readFileSync('teikas_json/sources.json', 'utf8'));
  const label = (source) =>
    joinLabelParts([
      source.authorsRaw,
      source.title,
      source.publicationPlace,
      source.publisher,
      source.year,
    ]);
  assert.deepEqual(
    sources
      .filter((source) => /\.\./.test(label(source)) && !/\.\.\./.test(label(source)))
      .map((s) => s.id),
    [],
  );
});
