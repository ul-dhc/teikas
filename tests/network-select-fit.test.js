import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// A menu of the network filter panel (data page) is one line in a box of a fixed width: the name
// ("Mezgli katrā kategorijā"), the chosen value and the arrow. With A+ the text grows, the box does
// not, and a name that cannot shrink pushed the value out of sight and the arrow over the border
// of the box. The name has to be the part that gives way, the value and the arrow stay in the box.
const panels = readFileSync('src/styles/filter-panels.css', 'utf8');
const network = readFileSync('src/network/style.css', 'utf8');
const menu = readFileSync('src/network/select-menu.ts', 'utf8');

const declarations = (css, selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&');
  const block = css.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'));
  assert.ok(block, `the rule ${selector} exists`);
  return Object.fromEntries(
    block[1]
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => [
        line.slice(0, line.indexOf(':')).trim(),
        line.slice(line.indexOf(':') + 1).trim(),
      ]),
  );
};

test('the name of a menu shrinks, so the value and the arrow stay in the box', () => {
  const label = declarations(panels, '.platform-filter-panel .ml-select-label');
  assert.equal(label.flex, '0 1 auto', 'the name may shrink');
  assert.equal(label['min-width'], '0', 'down to nothing, it is cut with an ellipsis');
  const ellipsis = declarations(network, '.ml-select-trigger > span');
  assert.equal(ellipsis.overflow, 'hidden');
  assert.equal(ellipsis['text-overflow'], 'ellipsis');
  assert.equal(ellipsis['white-space'], 'nowrap');
});

test('the value does not shrink, up to a share of the box, and the arrow does not shrink at all', () => {
  const value = declarations(panels, '.platform-filter-panel .ml-select-value');
  assert.equal(value.flex, '0 0 auto');
  assert.match(value['max-width'], /^\d+%$/, 'a long chosen value is cut at a share of the box');
  const arrow = declarations(network, '.ml-select-trigger > svg');
  assert.equal(arrow['flex-shrink'], '0');
});

test('the spaces between the name, the value and the arrow are margins, as before', () => {
  assert.equal(
    declarations(panels, ':root body .platform-filter-panel .ml-select-trigger').gap,
    '0',
  );
  assert.equal(
    declarations(panels, '.platform-filter-panel .ml-select-label')['margin-right'],
    '8px',
  );
  assert.equal(
    declarations(panels, '.platform-filter-panel .ml-select-value').margin,
    '0 12px 0 auto',
    'the 12px before the arrow of the box (.ml-select-trigger) stay, the value is pushed right',
  );
  assert.equal(declarations(network, '.ml-page .ml-select-trigger').gap, '12px');
});

test('the menu is built as name, value, arrow', () => {
  const order = [...menu.matchAll(/trigger\.(append|prepend)\(([^)]*)\)/g)].map(
    ([, method, args]) => `${method} ${args}`,
  );
  assert.deepEqual(order, ['append value, icon', 'prepend caption']);
});
