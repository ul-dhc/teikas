import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The light that follows the pointer over the dots of the home page map was a cream gradient made for the
// dark page. On the white page (contrast about 1.4:1) it did not show: the dots it touched only turned a
// dull grey-green. On the light theme the light is amber now; the dark theme keeps the cream.
const css = readFileSync('src/styles/palette.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const page = readFileSync('src/pages/index.astro', 'utf8');
const html = readFileSync('build/index.html', 'utf8');

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastWithWhite = (hex) => 1.05 / (luminance(hex) + 0.05);

const lightStop = (offset) => {
  const rule = css.match(
    new RegExp(
      `:root:not\\(\\[data-theme='dark'\\]\\) #latvia-home-light stop\\[offset='${offset.replace('.', '\\.')}'\\]\\s*\\{([^}]*)\\}`,
    ),
  );
  assert.ok(rule, `a light-theme rule for the stop at offset ${offset}`);
  return {
    color: rule[1].match(/stop-color:\s*(#[0-9a-f]{6})/i)?.[1],
    opacity: Number(rule[1].match(/stop-opacity:\s*([\d.]+)/)?.[1]),
  };
};

test('the pointer light has a rule for every stop on the light theme, and the page has those stops', () => {
  for (const offset of ['0', '.35', '.7', '1'])
    assert.match(
      html,
      new RegExp(`<stop[^>]*offset="${offset.replace('.', '\\.')}"`),
      `stop ${offset} in the page`,
    );
  const stops = ['0', '.35', '.7', '1'].map(lightStop);
  assert.deepEqual(
    stops.map((stop) => stop.opacity),
    [1, 0.85, 0.3, 0],
    'the light is strongest in the middle and fades out',
  );
});

test('on the white page the middle of the light is clearly darker than the page', () => {
  const { color } = lightStop('0');
  assert.ok(color, 'the middle colour is set');
  assert.ok(
    contrastWithWhite(color) >= 2.5,
    `contrast with white ${contrastWithWhite(color).toFixed(2)}`,
  );
  // The cream of the markup, which was shown on the light theme before, has about 1.4:1.
  assert.ok(contrastWithWhite('#ead9b3') < 1.6);
});

test('the dark theme keeps the cream light of the markup', () => {
  assert.match(page, /<stop offset="0" stop-color="#ead9b3"/);
  assert.ok(
    !/\[data-theme='dark'\]\s*#latvia-home-light/.test(css),
    'no override for the dark theme',
  );
});
