import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bug 32: on a phone the open menu of the site lay under the mode buttons, "Iestatījumi" and
// the counter of the map page, so "Tēmas", "Karte" and "Personas" could not be pressed. The
// cause is the order of layers, not the size of anything, so the browser is the real check;
// this test reads the stylesheet and keeps the one rule that fixes it.
const mobileCss = readFileSync('src/styles/mobile.css', 'utf8');

test('on narrow screens the map is one layer, so the open menu stays above its controls', () => {
  const phoneBlock = mobileCss.indexOf('@media (max-width: 850px) {');
  assert.ok(phoneBlock >= 0, 'mobile.css must have the block for screens up to 850px');

  const rule = mobileCss.match(
    /:root \.map-workspace,\s*:root \.map-workspace\.filters-collapsed\s*\{([^}]*)\}/,
  );
  assert.ok(rule, 'mobile.css must have the rule for .map-workspace on narrow screens');
  assert.ok(rule.index > phoneBlock, 'the rule must be inside the block for narrow screens');
  // A line that starts with "}" closes the media block; none may lie between its start and the rule.
  const between = mobileCss.slice(phoneBlock, rule.index);
  assert.ok(!/^\}/m.test(between), 'the rule must not be after the end of the media block');

  // isolation: isolate puts everything inside the workspace (toolbar z-index 12, counters,
  // panels) into one layer, which is then compared with the header only as a whole.
  assert.match(rule[1], /isolation:\s*isolate/);
});
