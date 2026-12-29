// npm run i18n:generate: turns the CSV back into src/i18n/ui.json.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalizeDisplayDashes } from '../src/lib/typography.js';

const source = new URL('../translations/ui-translations.csv', import.meta.url);
const target = new URL('../src/i18n/ui.json', import.meta.url);

function parseCsv(text) {
  const rows = [];
  let row = [],
    value = '',
    quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      value = '';
    } else value += char;
  }
  if (value || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

const languages = ['lv', 'de', 'en'];
const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ');

// The sheet is external input that goes live on the next deploy, so every row is checked before anything is written.
export function mergeTranslations(csv, current) {
  const [header, ...records] = parseCsv(csv);
  if (header?.join(',') !== 'key,lv,de,en') throw new Error('Expected CSV columns: key,lv,de,en');
  const output = { ...current },
    firstRow = new Map(),
    problems = [];
  records.forEach(([key, ...values], index) => {
    const row = index + 2,
      texts = languages.map((_, column) => values[column] ?? '');
    const report = (problem) => problems.push(`Row ${row}, ${key || '(no key)'}: ${problem}`);
    if (!key) {
      if (texts.some((text) => text.trim())) report('text without a key');
      return;
    }
    if (firstRow.has(key)) return report(`duplicate of row ${firstRow.get(key)}`);
    firstRow.set(key, row);
    if (!Object.hasOwn(current, key)) return report('unknown key, not in src/i18n/ui.json');
    const expected = placeholders(current[key].lv);
    languages.forEach((language, column) => {
      const text = texts[column];
      if (!text.trim()) return report(`${language} is blank`);
      if (/[<>]/.test(text)) report(`${language} contains < or >`);
      if (/[{}]/.test(text.replace(/\{\w+\}/g, ''))) report(`${language} has a broken placeholder`);
      else if (placeholders(text) !== expected)
        report(`${language} has placeholders "${placeholders(text)}", expected "${expected}"`);
    });
    output[key] = Object.fromEntries(
      languages.map((language, column) => [language, texts[column]]),
    );
  });
  if (problems.length) throw new Error(`Invalid interface translations:\n${problems.join('\n')}`);
  return normalizeDisplayDashes(output);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = mergeTranslations(
    await readFile(source, 'utf8'),
    JSON.parse(await readFile(target, 'utf8')),
  );
  await writeFile(target, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`Generated ${Object.keys(output).length} interface translations.`);
}
