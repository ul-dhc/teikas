// A link can name a person, place or theme that no longer exists. The value stays an active filter: it matches
// no legend and its tag names it. Dropping it would show the whole corpus as if it were the answer.
type Choice = { id: string; lv: string };
export const findOrUnresolved = <T extends Choice>(
  items: T[],
  value: string | null | undefined,
  matches: (item: T) => boolean,
): T | undefined =>
  value
    ? (items.find(matches) ??
      ({
        id: value,
        code: value,
        lv: value,
        de: value,
        en: value,
        topic: '',
        records: [],
      } as unknown as T))
    : undefined;
