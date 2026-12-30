import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { placeProfileMarkup } from '../src/map/place-profile.ts';

// Scripts that build HTML with texts from src/i18n/ui.json, which each deploy overwrites from an external sheet.
const files = [
  'src/map/main.ts',
  'src/persons/browser.ts',
  'src/scripts/admin-stats.ts',
  'src/pages/teksti/index.astro',
  'src/pages/teikas/index.astro',
];
const translators = new Set(['tr', 't', 'teikasT', 'label', 'peerLabel', 'networkKindLabel']),
  escapers = new Set(['esc', 'escapeHtml', 'trHtml']);
const code = (file) => {
  const text = readFileSync(file, 'utf8');
  return file.endsWith('.astro')
    ? text.slice(text.indexOf('<script>') + 8, text.lastIndexOf('</script>'))
    : text;
};
function unescaped(source) {
  const tree = ts.createSourceFile('x.ts', source, ts.ScriptTarget.Latest, true),
    found = [];
  const name = (node) =>
    ts.isCallExpression(node)
      ? ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : ''
      : '';
  const inside = (node) => {
    if (escapers.has(name(node))) return;
    if (translators.has(name(node))) {
      found.push(node.getText());
      return;
    }
    if (ts.isConditionalExpression(node)) {
      inside(node.whenTrue);
      inside(node.whenFalse);
      return;
    }
    ts.forEachChild(node, inside);
  };
  const visit = (node) => {
    if (
      ts.isTemplateExpression(node) &&
      /<\/?[a-z]/i.test(
        node.head.text + node.templateSpans.map((span) => span.literal.text).join(''),
      )
    )
      node.templateSpans.forEach((span) => inside(span.expression));
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return [...new Set(found)];
}
test('the check itself sees raw translations and accepts escaped ones', () => {
  assert.deepEqual(unescaped("x.innerHTML=`<b title=\"${tr('a')}\">${ok?`: ${t().b}`:''}</b>`"), [
    "tr('a')",
    't()',
  ]);
  assert.deepEqual(
    unescaped(
      "x.innerHTML=`<b title=\"${esc(tr('a'))}\">${trHtml('b')}</b>`;y.textContent=`${tr('c')} 1`",
    ),
    [],
  );
});
for (const file of files)
  test(`${file} escapes every translation it puts into HTML`, () =>
    assert.deepEqual(unescaped(code(file)), []));
test('place profiles escape translated text in content and attributes', () => {
  const record = {
    id: '130101001',
    placeId: 'p1',
    themeLv: 'A · B',
    themeDe: 'A · B',
    collector: 'C',
    collectorId: 'c1',
    narrator: '',
    narratorId: '',
  };
  const markup = placeProfileMarkup({
    name: 'X',
    records: [record],
    href: '/teksti/',
    tone: '#aaa',
    tr: () => '"><img src=x onerror=alert(1)>',
    format: String,
    categoryColor: () => '#aaa',
    english: false,
    chapterOf: () => ({ id: '1301', lv: 'A · B', de: 'A · B' }),
    grouped: true,
    connections: 1,
    networkRecords: 2,
    recordedPlaces: [{ id: 'p1', name: 'X', count: 1, href: '/teksti/' }],
    geography: {
      displayStatus: 'historical',
      verification: 'unresolved',
      mapUncertainty: { kind: 'area', reason: 'x' },
    },
  });
  assert.ok(!markup.includes('<img'));
  assert.ok(markup.includes('aria-label="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"'));
});
