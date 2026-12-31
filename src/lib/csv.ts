// The text of every CSV download of the site: the data pages, the persons, the texts and the map.
//
// The text starts with a byte-order mark, so that Excel reads the letters (ā, ē, ķ, š) right,
// and the rows end with "\r\n". A cell that starts with a character Excel takes for a formula
// ("=", "+", "-", "@", tab, return) gets an apostrophe in front, so that a name such as "-ts"
// stays text.
export const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
};

export const csvText = (rows: unknown[][]) =>
  '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
