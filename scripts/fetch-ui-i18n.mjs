// npm run i18n:fetch: downloads that CSV from the published Google Sheet (UI_TRANSLATIONS_CSV_URL).
// When the sheet cannot be had (Google is down, the sheet was unpublished), the committed CSV stays and
// the build goes on with it, so a deploy does not depend on the sheet being reachable at that moment.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { hasExpectedColumns, parseCsv } from './ui-translations-csv.mjs';
import { appendSummary, warning } from './workflow-log.mjs';

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// The text of the CSV, or an Error that says why there is none. A network error, a timeout and an HTTP
// error are tried again; a page that is not the CSV is not, because asking again gives the same page.
export async function downloadCsv(
  url,
  { fetchImpl = fetch, attempts = 3, pause = 3000, timeout = 30000 } = {},
) {
  let reason;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1) await sleep(pause * (attempt - 1));
    let text;
    try {
      const response = await fetchImpl(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeout),
      });
      if (!response.ok) {
        reason = `HTTP ${response.status}`;
        continue;
      }
      text = await response.text();
    } catch (error) {
      reason = error.name === 'TimeoutError' ? `no answer in ${timeout / 1000} s` : error.message;
      continue;
    }
    const csv = text.replace(/^\uFEFF/, '');
    if (!hasExpectedColumns(parseCsv(csv)[0]))
      throw new Error('the first row of the sheet must start with the columns key, lv, de, en');
    return csv.endsWith('\n') ? csv : `${csv}\n`;
  }
  throw new Error(`${reason} after ${attempts} attempt${attempts === 1 ? '' : 's'}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.UI_TRANSLATIONS_CSV_URL?.trim();
  if (!url) {
    throw new Error(
      'Missing UI_TRANSLATIONS_CSV_URL. Add the published Google Sheets CSV URL as a GitHub Actions repository variable.',
    );
  }
  try {
    const csv = await downloadCsv(url);
    await writeFile(new URL('../translations/ui-translations.csv', import.meta.url), csv);
    console.log('Downloaded interface translations from Google Sheets.');
  } catch (error) {
    const message = `Could not download interface translations: ${error.message}. The build uses the committed translations/ui-translations.csv.`;
    warning(message);
    await appendSummary(`### Interface translations of this run\n\n${message}`);
  }
}
