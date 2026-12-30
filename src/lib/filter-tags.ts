// The tags that show the chosen filters of the text list, and what removing one of them does.
const mostTags = 10;
// One tag per chosen value. Unticking one option of hundreds selects all the others, so above the limit
// a single tag with an empty value stands for the whole filter.
export const filterTags = (values: Set<string>) => (values.size > mostTags ? [''] : [...values]);
// A filter without values matches nothing. That is right for "clear all", but removing the last tag removes the filter.
export function removeFilterTag<T extends string>(
  explicit: Set<T>,
  values: Set<string>,
  type: T,
  value: string,
) {
  if (value) values.delete(value);
  else values.clear();
  if (!values.size) explicit.delete(type);
}
