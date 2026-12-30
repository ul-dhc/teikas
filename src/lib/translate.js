// Texts without an explicit key are recognised by what they say. Many texts belong to several keys, so the lookup
// happens once: later language changes use the remembered key for as long as nobody else has changed the text.
/** @param {Record<string,Record<string,string>>} ui */
export function createTranslator(ui) {
  const byText = new Map(),
    remembered = new WeakMap();
  for (const [key, entry] of Object.entries(ui))
    for (const text of Object.values(entry)) byText.set(text, key);
  /**
   * @param {object} owner the text node or element @param {string} slot 'text' or the attribute name
   * @param {string} current @param {string|undefined} explicit @param {string} lang @returns {string|null} null when there is nothing to translate
   */
  return (owner, slot, current, explicit, lang) => {
    if (!current) return null;
    const known = remembered.get(owner)?.[slot],
      key = explicit || (known?.text === current ? known.key : byText.get(current)),
      text = key && ui[key]?.[lang];
    if (!text) return null;
    remembered.set(owner, { ...remembered.get(owner), [slot]: { key, text } });
    return text;
  };
}
