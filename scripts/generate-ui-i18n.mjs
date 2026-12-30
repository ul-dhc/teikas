// npm run i18n:generate: turns the CSV back into src/i18n/ui.json.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalizeDisplayDashes } from '../src/lib/typography.js';
import { hasExpectedColumns, languages, parseCsv } from './ui-translations-csv.mjs';
import { appendSummary, warning } from './workflow-log.mjs';

const source = new URL('../translations/ui-translations.csv', import.meta.url);
const target = new URL('../src/i18n/ui.json', import.meta.url);

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ');

// What is wrong with the texts of one row, as sentences. Nothing is wrong when the list is empty.
function textProblems(texts, expected) {
  const problems = [];
  languages.forEach((language, column) => {
    const text = texts[column];
    if (!text.trim()) return problems.push(`${language} is blank`);
    if (/[<>]/.test(text)) problems.push(`${language} contains < or >`);
    if (/[{}]/.test(text.replace(/\{\w+\}/g, '')))
      problems.push(`${language} has a broken placeholder`);
    else if (placeholders(text) !== expected)
      problems.push(`${language} has placeholders "${placeholders(text)}", expected "${expected}"`);
  });
  return problems;
}

// The sheet is external input that goes live on the next deploy, so every row is checked before it is used.
// Two kinds of fault are told apart:
//  - A row whose texts are not usable yet (a language still empty, markup, a changed placeholder) is
//    skipped: the committed text stays and the row is listed in `skipped`. A half-finished row in a sheet
//    that people edit live must not stop a deploy that has nothing to do with it.
//  - A fault in the structure (the columns, a key the code does not know, a key twice, text without a
//    key) means that the sheet and the code do not match; this throws.
export function mergeTranslations(csv, current) {
  const [header, ...records] = parseCsv(csv);
  if (!hasExpectedColumns(header)) throw new Error('Expected CSV columns: key,lv,de,en');
  const translations = { ...current },
    firstRow = new Map(),
    skipped = [],
    structural = [];
  records.forEach(([key, ...values], index) => {
    const row = index + 2,
      texts = languages.map((_, column) => values[column] ?? '');
    if (!key) {
      if (texts.some((text) => text.trim()))
        structural.push(`Row ${row}, (no key): text without a key`);
      return;
    }
    if (firstRow.has(key))
      return structural.push(`Row ${row}, ${key}: duplicate of row ${firstRow.get(key)}`);
    firstRow.set(key, row);
    if (!Object.hasOwn(current, key))
      return structural.push(`Row ${row}, ${key}: unknown key, not in src/i18n/ui.json`);
    const problems = textProblems(texts, placeholders(current[key].lv));
    if (problems.length) return skipped.push({ row, key, problems });
    translations[key] = Object.fromEntries(
      languages.map((language, column) => [language, texts[column]]),
    );
  });
  if (structural.length)
    throw new Error(`Invalid interface translations:\n${structural.join('\n')}`);
  return { translations: normalizeDisplayDashes(translations), skipped };
}

// The texts that differ between two dictionaries, as { key, language, before, after }.
export function changedTexts(before, after) {
  return Object.keys(after).flatMap((key) =>
    languages
      .filter((language) => before[key]?.[language] !== after[key][language])
      .map((language) => ({
        key,
        language,
        before: before[key]?.[language] ?? '',
        after: after[key][language],
      })),
  );
}

// A short report for the summary of the workflow run.
export function summarize(changes, skipped, limit = 60) {
  const cell = (text) =>
    (text.length > 70 ? `${text.slice(0, 69)}…` : text)
      .replaceAll('|', '\\|')
      .replaceAll(/\s+/g, ' ');
  const lines = ['### Interface translations of this run', ''];
  lines.push(
    changes.length
      ? `${changes.length} texts of the CSV differ from the committed \`src/i18n/ui.json\`:`
      : 'The CSV gives the same texts as the committed `src/i18n/ui.json`.',
  );
  if (changes.length) {
    lines.push('', '| Key | Language | Committed | Published |', '| --- | --- | --- | --- |');
    for (const { key, language, before, after } of changes.slice(0, limit))
      lines.push(`| \`${key}\` | ${language} | ${cell(before)} | ${cell(after)} |`);
    if (changes.length > limit) lines.push('', `…and ${changes.length - limit} more.`);
  }
  if (skipped.length) {
    lines.push('', `${skipped.length} rows were skipped, the committed text stays:`, '');
    for (const { row, key, problems } of skipped)
      lines.push(`- row ${row}, \`${key}\`: ${problems.join('; ')}`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const current = JSON.parse(await readFile(target, 'utf8'));
  const { translations, skipped } = mergeTranslations(await readFile(source, 'utf8'), current);
  await writeFile(target, `${JSON.stringify(translations, null, 2)}\n`);
  for (const { row, key, problems } of skipped)
    warning(`Row ${row}, ${key}: ${problems.join('; ')}. The committed text stays.`);
  const changes = changedTexts(current, translations);
  await appendSummary(summarize(changes, skipped));
  console.log(
    `Generated ${Object.keys(translations).length} interface translations: ` +
      `${changes.length} texts differ from the committed ui.json, ${skipped.length} rows skipped.`,
  );
}
