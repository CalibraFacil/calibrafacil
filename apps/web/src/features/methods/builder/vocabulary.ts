export function pickOption<T extends string>(
  options: ReadonlyArray<T>,
  value: string | null,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback
}
