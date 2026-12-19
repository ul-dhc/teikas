import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoLabelsMax,
  labelChoiceFromParam,
  shownLabels,
  nextLabels,
  toolButton,
  limitMenu,
  moreNodesButton,
} from '../src/network/network-toolbar.ts';

test('the address keeps the label choice, and no value means the automatic choice', () => {
  assert.equal(labelChoiceFromParam(null), 'auto');
  assert.equal(labelChoiceFromParam(''), 'auto');
  assert.equal(labelChoiceFromParam('0'), 'off');
  assert.equal(labelChoiceFromParam('all'), 'all');
  assert.equal(labelChoiceFromParam('active'), 'active');
  assert.equal(labelChoiceFromParam('everything'), 'auto');
});

test('automatic names: all of them while the graph is small, else only those of active nodes', () => {
  assert.equal(shownLabels('auto', 1), 'all');
  assert.equal(shownLabels('auto', autoLabelsMax), 'all');
  assert.equal(shownLabels('auto', autoLabelsMax + 1), 'active');
  assert.equal(shownLabels('auto', 1474), 'active');
  for (const choice of ['active', 'all', 'off'])
    for (const count of [1, autoLabelsMax, 1474])
      assert.equal(shownLabels(choice, count), choice, 'a chosen mode does not depend on size');
});

test('the names button cycles through all three modes and comes back', () => {
  assert.equal(nextLabels('active'), 'all');
  assert.equal(nextLabels('all'), 'off');
  assert.equal(nextLabels('off'), 'active');
});

test('every tool button has an icon and a visible text', () => {
  const html = toolButton('data-network-action="fit"', 'rotate-ccw', 'Fit view');
  assert.match(html, /^<button type="button" data-network-action="fit">/);
  assert.match(html, /<i data-lucide="rotate-ccw"><\/i>/);
  assert.match(html, /<span class="ml-tool-label">Fit view<\/span><\/button>$/);
});

test('the node limit menu lists every step, marks the current one and names the last "all"', () => {
  const html = limitMenu('Nodes per category', [12, 24, 10000], 24, { limit: 10000, text: 'All' });
  assert.match(html, /<option value="12" >12<\/option>/);
  assert.match(html, /<option value="24" selected>24<\/option>/);
  assert.match(html, /<option value="10000" >All<\/option>/);
  assert.match(html, /aria-label="Nodes per category"/);
  assert.match(html, /data-network-setting="limit"/);
  assert.equal(html.match(/selected/g).length, 1);
});

test('the show more button asks the network for the next limit', () => {
  const html = moreNodesButton('Show more nodes');
  assert.match(html, /data-network-action="more-nodes"/);
  assert.match(html, /Show more nodes<\/button>$/);
});
