import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const legends = JSON.parse(readFileSync('teikas_json/legends.json', 'utf8'));
const assertRedirect = (file, destination) => {
  const html = readFileSync(`build/${file}`, 'utf8');
  assert.ok(html.includes(`const destination = "${destination}";`), file);
  assert.ok(html.includes('location.replace(destination + location.search + location.hash)'), file);
  assert.ok(html.includes(`<meta http-equiv="refresh" content="0;url=${destination}">`), file);
  assert.ok(html.includes(`<link rel="canonical" href="https://dhc.lu.lv${destination}">`), file);
  assert.ok(html.includes('<meta name="referrer" content="no-referrer">'), file);
};

test('every former legend address and the former browser forward to the text pages', () => {
  assertRedirect('teikas/index.html', '/teikas/teksti/');
  for (const { id } of legends) assertRedirect(`teikas/${id}/index.html`, `/teikas/teksti/${id}/`);
});

test('no source file links to the former addresses', () => {
  const files = readdirSync('src', { recursive: true }).filter((file) =>
    /\.(astro|ts|js)$/.test(file),
  );
  assert.ok(files.length > 20);
  for (const file of files)
    assert.doesNotMatch(
      readFileSync(`src/${file}`, 'utf8'),
      /(\}|BASE_URL\}?|\/teikas\/)teikas\//,
      file,
    );
});
