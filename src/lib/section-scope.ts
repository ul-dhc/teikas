// Collection IDs encode a four-digit chapter and a six-digit subsection.
export const sectionScope = (value: string | null) => (value && /^\d{6}$/.test(value) ? value : '');
export function scopeRecordsToSection<T extends { id: string }>(
  records: T[],
  section: string,
): T[] {
  return section ? records.filter((record) => record.id.startsWith(section)) : records;
}
// All records of a subsection share one title. An unknown subsection is named by its ID.
export const sectionTitle = (
  records: { id: string; titleLv: string; titleDe?: string }[],
  section: string,
  lang: string,
) => {
  const record = records.find((record) => record.id.startsWith(section));
  return record ? (lang === 'de' && record.titleDe) || record.titleLv : section;
};
