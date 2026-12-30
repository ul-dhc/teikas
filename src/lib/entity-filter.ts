// The filters of narrators, collectors and places work on IDs: two people (or two places) with the
// same display name are two options, two filter values and two entries in an address. The name is
// only the label. A record without a name belongs to the "unknown" option, whatever ID it has.
export type EntityField = 'narrator' | 'collector' | 'place';
type Entities = { [K in EntityField | `${EntityField}Id`]: string };
export type EntityOption = { id: string; name: string; label: string };
export const unknownEntity = '__unknown__';

// What a record counts as in the filter of one field: the ID, or the "unknown" value.
export const entityValue = (record: Entities, field: EntityField) =>
  record[field] ? record[`${field}Id`] : unknownEntity;

// The options of a filter, one per ID with a name, in the order of the records. Two options with
// the same name get their ID after the name, so that they can be told apart.
export function entityOptions(records: Entities[], field: EntityField): EntityOption[] {
  const names = new Map<string, string>();
  for (const record of records) {
    const id = record[`${field}Id`];
    if (record[field] && id && !names.has(id)) names.set(id, record[field]);
  }
  const sameName = new Map<string, number>();
  for (const name of names.values()) sameName.set(name, (sameName.get(name) ?? 0) + 1);
  return [...names].map(([id, name]) => ({
    id,
    name,
    label: sameName.get(name)! > 1 ? `${name} (${id})` : name,
  }));
}

// The filter values that an address, or a state kept by the browser, stands for. An ID names its
// person or place; an ID without a name stands for the unknown option; a name, as older links wrote
// it, stands for every person or place that has it. A value that matches nothing stays as it is: it
// is still a filter that matches no text, not a reason to show everything.
export function resolveEntityValue(
  records: Entities[],
  field: EntityField,
  value: string,
  // How a name of an older link is brought to the form that the records have.
  asName: (value: string) => string = (name) => name,
) {
  if (!value) return [];
  if (value === unknownEntity) return [unknownEntity];
  const name = asName(value),
    named = new Set<string>(),
    byName = new Set<string>();
  let known = false;
  for (const record of records) {
    const id = record[`${field}Id`];
    if (id === value) known = true;
    if (!record[field]) continue;
    named.add(id);
    if (record[field] === name) byName.add(id);
  }
  if (named.has(value)) return [value];
  if (known) return [unknownEntity];
  return byName.size ? [...byName] : [value];
}
