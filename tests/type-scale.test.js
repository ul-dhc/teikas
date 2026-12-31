import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Text on the site came in 69 sizes, from 9 px to 3 rem, which side by side did not look
// harmonious. All sizes are now steps of one scale (src/styles/type-scale.css). This test keeps
// it that way: a new rule must use a step, not a new number.
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
const sources = walk('src').filter((file) => /\.(css|astro)$/.test(file));
const scale = readFileSync('src/styles/type-scale.css', 'utf8');
// The scale is the part before the first @media; what is inside the media block is the phone override,
// which has its own test below.
const phoneStart = scale.indexOf('@media');
const tokens = Object.fromEntries(
  [...scale.slice(0, phoneStart).matchAll(/--((?:text|display)-[\w-]+):\s*([^;]+);/g)].map((m) => [
    m[1],
    m[2].trim(),
  ]),
);

// Fluid sizes that are deliberately their own: the hero of the home page, the logo, big figures,
// map tiles that grow with their box, the number of the 404 page, and the name on a narrow
// counter card of the home page (it shrinks with the card instead of being cut off).
const OWN_FLUID_SIZES = [
  'clamp(0.75rem, 1vw, 0.875rem)',
  'clamp(1rem, 1.6vw, 1.4rem)',
  'clamp(0.875rem, 1.15vw, 1.05rem)',
  'clamp(1.45rem, 2.5vw, 2.2rem)',
  'clamp(1.65rem, 2.5vw, 2.35rem)',
  'clamp(3.8rem, 9vw, 7.5rem)',
  'clamp(2.2rem, 3.5vw, 3.2rem)',
  'clamp(4.5rem, 14vw, 8rem)',
  'min(1rem, 13.5cqi)',
];
const ROOT = 'calc(16px * var(--font-scale))';

const declarations = sources.flatMap((file) => {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = file.endsWith('.astro')
    ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
    : text;
  return [...body.matchAll(/(?:^|[\s;{])(font-size|font)\s*:\s*([^;}]+)/g)].map((m) => ({
    file,
    property: m[1],
    value: m[2]
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\s*!important$/, ''),
  }));
});

test('the scale starts at 12 px and only grows, in rem so that A-/A+ scales it', () => {
  const steps = Object.entries(tokens).filter(([name]) => name.startsWith('text-'));
  assert.equal(steps.length, 10);
  const sizes = steps.map(([, value]) => {
    assert.match(value, /^[\d.]+rem$/, 'steps are in rem');
    return parseFloat(value);
  });
  assert.equal(sizes[0], 0.75, 'the smallest text is 0.75rem (12 px)');
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => a - b),
    'steps are in growing order',
  );
  assert.equal(new Set(sizes).size, sizes.length, 'no two steps are equal');
});

test('on a phone only the smallest step grows, to 13 px, and it stays below the next step', () => {
  const phone = scale.slice(phoneStart).match(/^@media \(max-width: 600px\) \{([^}]*\}[^}]*)\}/);
  assert.ok(phone, 'the phone override is a block for up to 600px');
  assert.deepEqual(
    [...phone[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
    [['--text-xs', '0.8125rem']],
    'no step but --text-xs changes on a phone',
  );
  assert.ok(0.8125 < parseFloat(tokens['text-sm']), 'the phone step stays below --text-sm');
});

test('every font size in the stylesheets is a step of the scale', () => {
  assert.ok(declarations.length > 300, 'the scan must find the declarations');
  const strangers = declarations.filter(({ property, value }) => {
    if (value === 'inherit' || value === ROOT || value === 'var(--legend-title-size)') return false;
    const rest = OWN_FLUID_SIZES.reduce((text, size) => text.replace(size, 'FLUID'), value);
    if (property === 'font-size') {
      return !/^(var\(--(text|display)-[\w-]+\)|FLUID)$/.test(rest);
    }
    // font: weight size/line-height family. No number with a unit may be left in it.
    return /\d(rem|px|em)\b/.test(rest);
  });
  assert.deepEqual(
    strangers.map(({ file, property, value }) => `${file}: ${property}: ${value}`),
    [],
    'use var(--text-xs) ... var(--text-6xl) or var(--display-page / --display-section)',
  );
});

test('every step that a stylesheet uses is defined', () => {
  const used = new Set(
    sources.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/var\(--((?:text|display)-[\w-]+)\)/g)].map(
        (m) => m[1],
      ),
    ),
  );
  assert.ok(used.size >= 8);
  for (const name of used) assert.ok(tokens[name], `--${name} is used but not defined`);
});

test('no step is dead: each one is used somewhere', () => {
  const css = sources.map((file) => readFileSync(file, 'utf8')).join('\n');
  for (const name of Object.keys(tokens)) {
    const uses = css.split(`var(--${name})`).length - 1;
    assert.ok(uses > 0, `--${name} is defined but never used; remove it or use it`);
  }
});

test('the scale reaches every page: the layout loads it before the other stylesheets', () => {
  const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
  const scaleImport = layout.indexOf("import '../styles/type-scale.css'");
  assert.ok(scaleImport >= 0);
  assert.ok(scaleImport < layout.indexOf("import '../styles/global.css'"));
  const built = readdirSync('build/_astro').filter((name) => name.endsWith('.css'));
  const withScale = built.filter((name) =>
    readFileSync(join('build/_astro', name), 'utf8').includes('--text-xs:'),
  );
  assert.ok(withScale.length >= 1, 'the built stylesheets must carry the scale');
});
