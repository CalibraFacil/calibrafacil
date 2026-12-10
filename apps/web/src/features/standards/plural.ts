/** "1 certificado" / "3 certificados": the count with the right noun form. */
export function pluralize(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`
}
