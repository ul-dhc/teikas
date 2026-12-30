import assert from 'node:assert/strict';
import test from 'node:test';
import { copyText } from '../src/lib/copy-text.ts';

// copyText tells the caller whether the text reached the clipboard, so that a button can say
// "Copied" only when it did.
function withBrowser({ clipboard, execCommand }, run) {
  const saved = { navigator: globalThis.navigator, document: globalThis.document };
  const area = { style: {}, select() {}, remove() {} };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });
  globalThis.document = {
    createElement: () => area,
    body: { append() {} },
    execCommand,
  };
  return run().finally(() => {
    Object.defineProperty(globalThis, 'navigator', { value: saved.navigator, configurable: true });
    globalThis.document = saved.document;
  });
}

test('the clipboard accepts the text', async () => {
  let written = '';
  const copied = await withBrowser(
    { clipboard: { writeText: async (text) => (written = text) }, execCommand: () => false },
    () => copyText('https://example.org/'),
  );
  assert.equal(copied, true);
  assert.equal(written, 'https://example.org/');
});

test('when the clipboard refuses, the fallback decides', async () => {
  const refuse = { writeText: async () => Promise.reject(new Error('denied')) };
  assert.equal(
    await withBrowser({ clipboard: refuse, execCommand: () => true }, () => copyText('x')),
    true,
  );
  assert.equal(
    await withBrowser({ clipboard: refuse, execCommand: () => false }, () => copyText('x')),
    false,
  );
  assert.equal(
    await withBrowser(
      {
        clipboard: undefined,
        execCommand: () => {
          throw new Error('no');
        },
      },
      () => copyText('x'),
    ),
    false,
  );
});
