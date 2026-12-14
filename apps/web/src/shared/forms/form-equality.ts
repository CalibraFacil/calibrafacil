import { isRecord } from '@calibra-facil/shared/record'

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
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`)
    return `{${entries.join(',')}}`
  }
  return 'null'
}
