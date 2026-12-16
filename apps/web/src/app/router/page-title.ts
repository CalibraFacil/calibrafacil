const BRAND = 'CalibraFácil'

export function pageTitle(...segments: ReadonlyArray<string>): string {
  return [...segments, BRAND].join(' | ')
}
