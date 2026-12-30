// Pieces of the source citations of the tales that need care: the year of recording that the
// metadata mentions, and the label of a source that joins its parts.

// The year in the original metadata ("Balss 1889. g.", "Etn. I, 1891, 85"). From "LP" on the metadata
// cites the volume and the page of the collection "Latviešu pasakas un teikas" ("LP, VII, 1754, 5"),
// and a page number can look like a year.
/** @param {string|null|undefined} metadata @returns {string} the year, or '' */
export const yearInMetadata = (metadata) =>
  (metadata ?? '').split(/\bLP\b/)[0].match(/\b(1[6-9]\d{2}|20\d{2})\b/)?.[1] ?? '';

// Joins the parts of a label with a full stop between them; a part that ends in a full stop
// already (an author's initial: "Lerhis-Puškaitis, A.") does not get a second one. Empty parts are left out.
/** @param {(string|null|undefined)[]} parts @returns {string} */
export const joinLabelParts = (parts) =>
  parts
    .filter(Boolean)
    .reduce(
      (label, part) => (label ? label + (/[.!?]$/.test(label) ? ' ' : '. ') + part : part),
      '',
    );
