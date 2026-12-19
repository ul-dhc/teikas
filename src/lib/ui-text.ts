// Interface texts: how a script finds the text for a key such as "map.filterAll.theme".
//
// All texts are in i18n/ui.json. BaseLayout puts them into the page as JSON in the element
// #ui-translations, so any script can read them as soon as it runs, without waiting for another
// script. Reading them directly avoids a flash of raw keys on the page.
export type UiDictionary = Record<string, Record<string, string>>;

export function readUiDictionary(): UiDictionary {
  return JSON.parse(document.querySelector('#ui-translations')?.textContent || '{}');
}

// The text for `key` in `lang`. Without a text in that language the Latvian one is used, and
// without any text the key itself. {name} in the text is replaced by values.name.
export function translateKey(
  dictionary: UiDictionary,
  lang: string,
  key: string,
  values: Record<string, string | number> = {},
): string {
  return (dictionary[key]?.[lang] || dictionary[key]?.lv || key).replace(/\{(\w+)\}/g, (_, name) =>
    String(values[name] ?? ''),
  );
}
