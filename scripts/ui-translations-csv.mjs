// The CSV of interface translations: how it is read and which columns it must start with.

export function parseCsv(text) {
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

export const languages = ['lv', 'de', 'en'];
export const columns = ['key', ...languages];

// A sheet may have more columns to the right (remarks, a status); only the first four are read.
export const hasExpectedColumns = (header) =>
  columns.every((name, index) => header?.[index]?.trim() === name);
