// The feedback receiver accepts page addresses of up to 20,000 characters, but long filter lists exceed that.
// Leave out the longest parameters, and name them in `omitted` so that the reader of the report knows.
/** @param {string} href @param {number} [longest] @returns {string} */
export function reportAddress(href, longest = 20000) {
  if (href.length <= longest) return href;
  const url = new URL(href),
    omitted = [];
  // The fragment holds the open tab and long selections: #network&selection=…
  const fragment = () => url.hash.slice(1).split('&'),
    name = (/** @type {string} */ part) => part.split('=')[0];
  while (url.href.length > longest) {
    const sizes = new Map();
    for (const part of [...url.search.slice(1).split('&'), ...fragment()].filter(
      (part) => part.includes('=') && name(part) !== 'omitted',
    ))
      sizes.set(name(part), (sizes.get(name(part)) ?? 0) + part.length);
    if (!sizes.size) return url.origin + url.pathname;
    const largest = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
    url.search = url.search
      .slice(1)
      .split('&')
      .filter((part) => name(part) !== largest)
      .join('&');
    url.hash = fragment()
      .filter((part) => !part.includes('=') || name(part) !== largest)
      .join('&');
    omitted.push(largest);
    url.searchParams.set('omitted', omitted.join(','));
  }
  return url.href;
}
