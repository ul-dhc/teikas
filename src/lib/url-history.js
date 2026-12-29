// Writes view state to the address bar. A navigation step adds one entry, and only when the address changes.
// Continuous changes (zoom, pan, sliders) replace the current entry once the gesture pauses: Safari limits
// replaceState as well as pushState.
export function createUrlHistory(win = window, written = () => {}, delay = 200) {
  let pending = null,
    timer = 0;
  const cancel = () => {
    win.clearTimeout(timer);
    pending = null;
  };
  const write = (href, method) => {
    if (href === win.location.href) return;
    win.history[method]({}, '', href);
    written();
  };
  const flush = () => {
    const update = pending;
    cancel();
    // Skip the update if something else has navigated in the meantime.
    if (update && update.from === win.location.href) write(update.href, 'replaceState');
  };
  win.addEventListener('pagehide', flush);
  return {
    cancel,
    push(url) {
      flush();
      write(new URL(url, win.location.href).href, 'pushState');
    },
    replace(url) {
      cancel();
      pending = { href: new URL(url, win.location.href).href, from: win.location.href };
      timer = win.setTimeout(flush, delay);
    },
  };
}
