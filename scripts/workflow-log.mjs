// What the translation scripts say to a person reading a GitHub Actions run: a warning that shows up
// as an annotation, and a few lines in the summary of the job. Outside GitHub they only print.
import { appendFile } from 'node:fs/promises';

// GitHub reads a warning from one line; a percent sign, a carriage return and a line feed are written as codes.
const escapeAnnotation = (text) =>
  text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

export function warning(message, env = process.env, write = console.log) {
  write(
    env.GITHUB_ACTIONS
      ? `::warning title=Interface translations::${escapeAnnotation(message)}`
      : `Warning: ${message}`,
  );
}

export async function appendSummary(markdown, env = process.env) {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
