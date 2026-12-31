// Draws the icons into the HTML of the pages themselves.
//
// The pages write an icon as `<i data-lucide="name"></i>`, and lucide replaces it with the svg
// in the browser (scripts/icons.ts). That only happens when the scripts have run, so for a
// moment the page showed holes where the icons belong. inlineIcons does the same replacement
// when the pages are built: the svg is in the HTML and on screen in the first frame. The redraw
// in the browser then finds it by `data-lucide` and puts an identical svg in its place, so it
// changes nothing that is visible.
import { icons } from 'lucide';

type Shape = [string, Record<string, string | number>, Shape[]?];
type Attributes = [name: string, value: string][];

// The attributes that lucide gives every icon (defaultAttributes of lucide), and the ones that
// renderIcons adds on top of them.
const defaults: Attributes = [
  ['xmlns', 'http://www.w3.org/2000/svg'],
  ['width', '24'],
  ['height', '24'],
  ['viewBox', '0 0 24 24'],
  ['fill', 'none'],
  ['stroke', 'currentColor'],
  ['stroke-width', '1.8'],
  ['stroke-linecap', 'round'],
  ['stroke-linejoin', 'round'],
];

// The name conversion of lucide (toPascalCase), so that both find the same icon:
// "chart-no-axes-column" is ChartNoAxesColumn.
const pascal = (name: string) => {
  const camel = name.replace(/^([A-Z])|[\s-_]+(\w)/g, (_match, first: string, letter: string) =>
    letter ? letter.toUpperCase() : first.toLowerCase(),
  );
  return camel.charAt(0).toUpperCase() + camel.slice(1);
};

const escapeValue = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

const shapeMarkup = ([tag, values, children]: Shape): string =>
  `<${tag}${Object.entries(values)
    .map(([name, value]) => ` ${name}="${escapeValue(String(value))}"`)
    .join('')}>${(children ?? []).map(shapeMarkup).join('')}</${tag}>`;

const inner = new Map<string, string>();
const innerMarkup = (name: string) => {
  let markup = inner.get(name);
  if (markup === undefined) {
    const shapes = (icons as Record<string, Shape[] | undefined>)[pascal(name)];
    if (!shapes) throw new Error(`Unknown lucide icon: ${name}`);
    markup = shapes.map(shapeMarkup).join('');
    inner.set(name, markup);
  }
  return markup;
};

// The attributes of an opening tag, as they are written in the HTML (the values stay escaped).
const attributePattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const readAttributes = (source: string): Attributes =>
  [...source.matchAll(attributePattern)].map((match) => [
    match[1],
    match[2] ?? match[3]?.replaceAll('"', '&quot;') ?? match[4] ?? '',
  ]);

// The svg for one `<i data-lucide="name" ...></i>`: the markup that renderIcons makes of it,
// with the attributes of the placeholder kept (lucide keeps them as well).
export function iconMarkup(attributes: Attributes) {
  const name = attributes.find(([key]) => key === 'data-lucide')![1];
  const own = new Map(attributes);
  const result = new Map<string, string>(defaults);
  result.set('data-lucide', name);
  result.set('aria-hidden', 'true');
  for (const [key, value] of attributes) result.set(key, value);
  const classes = ['lucide', `lucide-${name}`, ...(own.get('class') ?? '').split(' ')];
  result.set(
    'class',
    classes.filter((item, index) => item.trim() && classes.indexOf(item) === index).join(' '),
  );
  const open = [...result].map(([key, value]) => ` ${key}="${value}"`).join('');
  return `<svg${open}>${innerMarkup(name)}</svg>`;
}

// What is left alone: scripts and styles (their text only looks like HTML) and comments.
const skipped = /(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/gi;
const placeholder =
  /<i((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*><\/i>/g;

// Replaces every `<i data-lucide="name"></i>` in the HTML of a page by its svg.
export function inlineIcons(html: string) {
  return html
    .split(skipped)
    .map((part, index) =>
      index % 2
        ? part
        : part.replace(placeholder, (whole, source: string) => {
            const attributes = readAttributes(source);
            return attributes.some(([key]) => key === 'data-lucide')
              ? iconMarkup(attributes)
              : whole;
          }),
    )
    .join('');
}
