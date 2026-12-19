import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// In the dark theme every page showed the moon on the theme button for a moment and then the sun: the HTML
// always had the moon, and the script replaced it only after it had run. Now both icons are in the HTML and
// CSS shows the one for the theme that the head script has already put on <html> before the first frame.
const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
const icons = readFileSync('src/styles/icons.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('the built pages have both theme icons in the button, so the first frame needs no script', () => {
  for (const page of ['index.html', 'teksti/index.html', 'dati/index.html']) {
    const html = readFileSync(new URL(`../build/${page}`, import.meta.url), 'utf8');
    const button = html.match(/<button[^>]*data-theme-toggle[^>]*>.*?<\/button>/s)?.[0] ?? '';
    for (const name of ['moon', 'sun'])
      assert.match(
        button,
        new RegExp(`<svg[^>]*data-lucide="${name}"[^>]*data-theme-icon="${name}"`),
        `${page} ${name}`,
      );
  }
});

test('CSS hides the icon that does not belong to the current theme', () => {
  const hide = icons.match(
    /:root:not\(\[data-theme='dark'\]\) \.theme-toggle \[data-theme-icon='sun'\],\s*:root\[data-theme='dark'\] \.theme-toggle \[data-theme-icon='moon'\]\s*\{([^}]*)\}/,
  );
  assert.ok(hide, 'both selectors are in one rule');
  assert.match(hide[1], /display:\s*none/);
});

test('the script no longer swaps the icon after load, and the head script still sets the theme first', () => {
  assert.ok(!/\.dataset\.lucide\s*=/.test(layout), 'applyTheme must not change the icon');
  const head = layout.indexOf("d.dataset.theme = s.getItem('teikas-theme')");
  assert.ok(head > 0 && head < layout.indexOf('<body>'), 'the theme is set in the head');
});
