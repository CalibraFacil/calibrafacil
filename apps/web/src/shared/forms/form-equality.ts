import { isRecord } from '@calibra-facil/shared/record'

/**
 * "Is the form different from what it was loaded with?" for the dirty marker
 * of an edit form.
 *
 * Comparing `JSON.stringify` of the two states reports a change when nothing
 * the user can see changed: key order after a field is cleared and typed again,
 * `''` against a missing key, `null` against `undefined`, a date picked again
 * for the same instant. This compares the canonical values instead: object keys
 * in any order, blank values (`''`, whitespace, `null`, `undefined`) equal to
 * an absent one, strings trimmed, dates by instant.
 */
export function formValuesEqual(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b)
}

function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  )
}

function canonical(value: unknown): string {
  if (isBlank(value)) return 'null'
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'null' : `d:${value.getTime()}`
  }
  if (typeof value === 'string') return `s:${JSON.stringify(value.trim())}`
  if (typeof value === 'number' || typeof value === 'boolean') {
    return `${typeof value}:${String(value)}`
  }
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (isRecord(value)) {
    const entries = Object.entries(value)
      .filter(([, entry]) => !isBlank(entry))
      .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`)
    return `{${entries.join(',')}}`
  }
  return 'null'
}
