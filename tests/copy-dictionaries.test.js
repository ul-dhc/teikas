// The texts of the site exist in three languages (lv, de, en). These tests check that no
// language is missing a text that another has, and that no text is left without a user.
//
// A text counts as "used" when its key appears in some script or page outside the file that
// defines it. This cannot prove that the text is shown, but a key that appears nowhere else
// is certainly dead.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as networkCopy from '../src/network/copy.ts';
import * as overviewCopy from '../src/ml-index/dashboard-copy.ts';
import { codeFiles, read } from './source-files.js';

const LANGUAGES = ['lv', 'de', 'en'];

// Every export of the module that is a { lv, de, en } dictionary, keyed "file:exportName".
const dictionaries = (file, module) =>
  Object.entries(module)
    .filter(([, value]) => LANGUAGES.every((language) => language in value))
    .map(([name, value]) => ({ name: `${file}:${name}`, file, value }));

const all = [
  ...dictionaries('src/network/copy.ts', networkCopy),
  ...dictionaries('src/ml-index/dashboard-copy.ts', overviewCopy),
];

test('both copy files contain the dictionaries these tests are meant to check', () => {
  // Guards the tests themselves: if an export is renamed, they must not silently check nothing.
  assert.deepEqual(all.map(({ name }) => name.split(':')[1]).sort(), [
    'dashboardCopy',
    'dashboardCopy',
    'extraCopy',
    'networkCopy',
    'networkUnknownCopy',
    'nodeSizeCopy',
    'settingsCopy',
  ]);
});

test('Latvian, German and English have the same keys in every dictionary', () => {
  const problems = [];
  for (const { name, value } of all) {
    const reference = new Set(Object.keys(value.lv));
    for (const language of ['de', 'en']) {
      const keys = new Set(Object.keys(value[language]));
      for (const key of reference) {
        if (!keys.has(key)) problems.push(`${name}: "${key}" is missing in ${language}`);
      }
      for (const key of keys) {
        if (!reference.has(key)) problems.push(`${name}: "${key}" is in ${language} but not in lv`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('no text in the dictionaries is empty', () => {
  const problems = [];
  for (const { name, value } of all) {
    for (const language of LANGUAGES) {
      for (const [key, text] of Object.entries(value[language])) {
        if (typeof text === 'string' && text.trim() === '')
          problems.push(`${name}.${language}.${key}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('every key of every dictionary is mentioned in some script or page', () => {
  const code = codeFiles();
  const problems = [];
  for (const { name, file, value } of all) {
    const elsewhere = code
      .filter((source) => source.file !== file)
      .map((source) => source.text)
      .join('\n');
    for (const key of Object.keys(value.lv)) {
      if (!new RegExp(`(?<![\\w$])${key}(?![\\w$])`).test(elsewhere)) {
        problems.push(`${name}: "${key}" is not used anywhere`);
      }
    }
  }
  assert.deepEqual(problems, [], 'Remove these texts, or use them.');
});

test('every interface text in ui.json has Latvian, German and English wording', () => {
  const ui = JSON.parse(read('src/i18n/ui.json'));
  const problems = [];
  for (const [key, texts] of Object.entries(ui)) {
    for (const language of LANGUAGES) {
      if (typeof texts[language] !== 'string' || texts[language].trim() === '') {
        problems.push(`${key}.${language}`);
      }
    }
    for (const language of Object.keys(texts)) {
      if (!LANGUAGES.includes(language)) problems.push(`${key}.${language} is not a site language`);
    }
  }
  assert.deepEqual(problems, []);
});
