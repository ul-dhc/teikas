// The graph is one tab stop. Inside it the arrow keys move between nodes, and typing jumps to a node by name.
const fold = (/** @type {string} */ text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase();
/**
 * @param {string} key @param {number} current @param {string[]} names @param {string} [typed] text typed so far, including this key
 * @returns {number} the node to move to, or -1 when the key does not move
 */
export function nextNode(key, current, names, typed = '') {
  const last = names.length - 1;
  if (last < 0) return -1;
  if (key === 'ArrowRight' || key === 'ArrowDown') return current >= last ? 0 : current + 1;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return current <= 0 ? last : current - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  if (!typed) return -1;
  // Repeating one letter goes through the names that begin with it.
  const letters = fold(typed),
    term = [...letters].every((letter) => letter === letters[0]) ? letters[0] : letters;
  for (let step = term.length > 1 ? 0 : 1; step <= names.length; step++) {
    const index = (current + step) % names.length;
    if (fold(names[index]).startsWith(term)) return index;
  }
  return -1;
}
/**
 * Puts the elements in the given order without ever moving `keep`: an element that is moved loses the keyboard focus.
 * @param {Element[]} ordered @param {Element|null} keep
 */
export function arrangeAround(ordered, keep) {
  const at = Math.max(0, keep ? ordered.indexOf(keep) : 0);
  for (let i = at - 1; i >= 0; i--)
    if (ordered[i + 1].previousElementSibling !== ordered[i]) ordered[i + 1].before(ordered[i]);
  for (let i = at + 1; i < ordered.length; i++)
    if (ordered[i - 1].nextElementSibling !== ordered[i]) ordered[i - 1].after(ordered[i]);
}
