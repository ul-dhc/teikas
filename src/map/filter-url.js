// The address names whichever is shorter: the chosen values of a list filter or the ones left out.
// Unticking one of 824 collectors would otherwise write the other 823 and exceed what servers accept.
/** @param {boolean} active @param {Set<string>} chosen @param {string[]} options @returns {{mode:string,value:string}} */
export function filterParams(active, chosen, options) {
  if (!active) return { mode: '', value: '' };
  const left = options.filter((value) => !chosen.has(value));
  // A value from an old link that is no longer an option must stay in the address.
  const known = [...chosen].every((value) => options.includes(value));
  return known && left.length < chosen.size
    ? { mode: 'except', value: left.join('|') }
    : { mode: 'selection', value: [...chosen].join('|') };
}
