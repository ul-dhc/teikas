import test from 'node:test';
import assert from 'node:assert/strict';
import { showPlatformTooltip, hidePlatformTooltip } from '../src/scripts/tooltips.ts';

const element = (name) => ({
  name,
  hidden: false,
  parentElement: null,
  style: {},
  setAttribute() {},
  getAttribute: () => null,
  removeAttribute() {},
  replaceChildren() {},
  append(child) {
    child.parentElement = this;
  },
  getBoundingClientRect: () => ({ width: 10, height: 10 }),
});
test('the tooltip is shown inside the open dialog or the fullscreen element, and otherwise in the page', () => {
  const body = element('body'),
    dialog = element('dialog'),
    workspace = element('workspace');
  let tip;
  globalThis.innerWidth = globalThis.innerHeight = 100;
  globalThis.document = {
    body,
    fullscreenElement: null,
    createElement: () => {
      const created = element('created');
      tip ??= created;
      return created;
    },
  };
  const anchor = { left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 },
    button = (host) => ({ ...element('button'), closest: () => host });
  showPlatformTooltip('a', anchor, button(null));
  assert.equal(tip.parentElement, body);
  document.fullscreenElement = workspace;
  showPlatformTooltip(['a', 'b'], anchor);
  assert.equal(tip.parentElement, workspace);
  showPlatformTooltip('a', anchor, button(dialog));
  assert.equal(tip.parentElement, dialog);
  document.fullscreenElement = null;
  showPlatformTooltip('a', anchor);
  assert.equal(tip.parentElement, body);
  hidePlatformTooltip();
});
