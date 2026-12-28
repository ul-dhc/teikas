import assert from 'node:assert/strict';
import test from 'node:test';
import { iconMarkup, inlineIcons } from '../src/lib/inline-icons.ts';

const svgOf = (html) => html.match(/<svg[^>]*>/)[0];

test('a placeholder becomes the svg that lucide draws in the browser', () => {
  const html = inlineIcons('<p><i data-lucide="arrow-left"></i></p>');
  assert.match(
    html,
    /^<p><svg [^>]*data-lucide="arrow-left"[^>]*><path d="m12 19-7-7 7-7"><\/path>/,
  );
  assert.match(html, /<path d="M19 12H5"><\/path><\/svg><\/p>$/);
  assert.ok(!html.includes('<i '));
});

test('the svg carries the defaults and the attributes of renderIcons', () => {
  const tag = svgOf(inlineIcons('<i data-lucide="search"></i>'));
  for (const attribute of [
    'xmlns="http://www.w3.org/2000/svg"',
    'width="24"',
    'height="24"',
    'viewBox="0 0 24 24"',
    'fill="none"',
    'stroke="currentColor"',
    'stroke-width="1.8"',
    'stroke-linecap="round"',
    'stroke-linejoin="round"',
    'aria-hidden="true"',
    'class="lucide lucide-search"',
  ]) {
    assert.ok(tag.includes(attribute), `${attribute} is missing in ${tag}`);
  }
});

test('the attributes of the placeholder are kept, its classes are merged without repeats', () => {
  const tag = svgOf(
    inlineIcons(
      '<i class="icon lucide small icon" data-astro-cid-abc="" data-lucide="check" aria-hidden="false" data-note="a &amp; &quot;b&quot;"></i>',
    ),
  );
  assert.ok(tag.includes('class="lucide lucide-check icon small"'), tag);
  assert.ok(tag.includes('data-astro-cid-abc=""'), tag);
  assert.ok(tag.includes('aria-hidden="false"'), tag);
  assert.ok(tag.includes('data-note="a &amp; &quot;b&quot;"'), tag);
  assert.equal(tag.match(/aria-hidden=/g).length, 1);
  assert.equal(tag.match(/data-lucide=/g).length, 1);
});

test('single-quoted and unquoted attribute values are understood', () => {
  const tag = svgOf(inlineIcons(`<i data-lucide=check class='a b' data-x='say "hi"'></i>`));
  assert.ok(tag.includes('class="lucide lucide-check a b"'), tag);
  assert.ok(tag.includes('data-x="say &quot;hi&quot;"'), tag);
});

test('only placeholders with data-lucide are replaced', () => {
  const html = '<i class="plain"></i><em data-lucide="check"></em><i data-lucide="check">text</i>';
  assert.equal(inlineIcons(html), html);
});

test('scripts, styles and comments are left as they are', () => {
  const html =
    '<script>el.innerHTML = \'<i data-lucide="check"></i>\'</script>' +
    '<style>/* <i data-lucide="check"></i> */</style>' +
    '<!-- <i data-lucide="check"></i> -->' +
    '<template><i data-lucide="check"></i></template>';
  const result = inlineIcons(html);
  assert.ok(result.startsWith(html.slice(0, html.indexOf('<template>'))));
  assert.ok(result.includes('<template><svg '));
});

test('an icon that lucide does not have stops the build', () => {
  assert.throws(
    () => inlineIcons('<i data-lucide="no-such-icon"></i>'),
    /Unknown lucide icon: no-such-icon/,
  );
});

test('the result is stable: svgs are not touched a second time', () => {
  const once = inlineIcons('<i data-lucide="x"></i><i data-lucide="menu" class="a"></i>');
  assert.equal(inlineIcons(once), once);
});

test('iconMarkup repeats the attribute order of the browser', () => {
  assert.equal(
    iconMarkup([
      ['class', 'k'],
      ['data-lucide', 'x'],
    ]).match(/^<svg ([^>]*)>/)[1],
    'xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" data-lucide="x" aria-hidden="true" class="lucide lucide-x k"',
  );
});
