// A back link that steps through history, or follows its href to the list when there is nothing to return to.
// A new tab opened from this site has an internal referrer but no previous page, and history.length stops
// showing that once the visitor has moved on and come back. So the first entry of a tab is marked in its state.
export function markFirstEntry(history) {
  if (history.length === 1) history.replaceState({ ...history.state, firstInTab: true }, '');
}

// Going back is right when the visitor came from a page of this site (under `base`) and this is not the
// first entry of the tab. The referrer is compared as an address: "https://dhc.lu.lv.example.org/" starts with
// the origin as text, but it is another site.
export function canStepBack(referrer, origin, state, base = '/') {
  if (state?.firstInTab) return false;
  try {
    const from = new URL(referrer);
    return from.origin === origin && from.pathname.startsWith(base);
  } catch {
    return false;
  }
}

// A click with Ctrl, Cmd, Shift or Alt keeps its own meaning (a new tab or window) and follows the link.
export function installBackLink(base) {
  document.querySelector('[data-back]')?.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!canStepBack(document.referrer, location.origin, history.state, base)) return;
    event.preventDefault();
    history.back();
  });
}
