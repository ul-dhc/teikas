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
// The text browser filters by name. A known ID without a name belongs to the "unknown" option.
export const nameForId = <F extends 'place' | 'collector' | 'narrator'>(
  records: Record<F | `${F}Id`, string>[],
  field: F,
  id: string,
  unknown: string,
) => {
  const record = records.find((record) => record[`${field}Id`] === id);
  return record ? record[field] || unknown : id;
};
