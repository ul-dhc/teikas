// Tests that look for a piece of source code compare it without formatting,
// so re-indenting or re-wrapping a file cannot make them fail or silently pass.

// JavaScript, TypeScript and Astro: no whitespace, no trailing commas, single quotes.
export const compactCode = (text) =>
  text
    .replace(/\s+/g, '')
    .replace(/,(?=[)\]}])/g, '')
    .replace(/"/g, "'");

// CSS: one spelling of spaces, last semicolons and attribute quotes,
// so selectors and declarations can be compared as plain text.
export const compactCss = (css) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{};,>]) ?/g, '$1')
    .replace(/: /g, ':')
    .replace(/ \/ /g, '/')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
    .replace(/@media /g, '@media')
    .replace(/;\}/g, '}')
    .replace(/\[([\w-]+)=['"]([\w-]+)['"]\]/g, '[$1=$2]')
    .trim();
