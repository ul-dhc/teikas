// A back link that steps through history, or follows its href to the list when there is nothing to return to.
// A new tab opened from this site has an internal referrer but no previous page, and history.length stops
// showing that once the visitor has moved on and come back. So the first entry of a tab is marked in its state.
export function markFirstEntry(history) {
  if (history.length === 1) history.replaceState({ ...history.state, firstInTab: true }, '');
}

export function canStepBack(referrer, origin, state) {
  return referrer.startsWith(origin) && !state?.firstInTab;
}
