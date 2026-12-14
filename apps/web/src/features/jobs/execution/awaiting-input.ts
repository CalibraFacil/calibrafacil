import { t } from '@lingui/core/macro'
import type { FormulaResult } from '@/features/methods/runtime/types'

export const AWAITING_INPUT_ERROR_CODE = 'AWAITING_INPUT'

export const PREVIEW_UNAVAILABLE_ERROR_CODE = 'PREVIEW_UNAVAILABLE'

export type MutedPreviewKind = 'awaiting' | 'preview'

const MISSING_IDENTIFIER_CODES: ReadonlySet<string> = new Set([
  'ERR_MISSING_INPUT',
  'ERR_UNKNOWN_IDENTIFIER',
])

const STANDARD_VARIABLE = /^std_\d+_/

export function isAwaitingInputResult(result: FormulaResult): boolean {
  return (
    Boolean(result.error) &&
    (result.errorCode === AWAITING_INPUT_ERROR_CODE ||
      result.errorCode === PREVIEW_UNAVAILABLE_ERROR_CODE)
  )
}

export function referencedIdentifiers(expression: string): string[] {
  const names = new Set<string>()
  for (const match of expression.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) {
    const rest = expression.slice((match.index ?? 0) + match[0].length)
    if (/^\s*\(/.test(rest)) continue
    names.add(match[0])
  }
  return [...names]
}

function holdsValue(value: unknown, rowCount: number | null): boolean {
  if (value === undefined || value === null || value === '') return false
  if (Array.isArray(value) && rowCount !== null) {
    if (value.length < rowCount) return false
    return value.every(
      (item) => item !== undefined && item !== null && item !== '',
    )
  }
  return true
}

function cellFilled(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

export function classifyMissingIdentifier({
  result,
  expression,
  context,
  rowCount,
  benchInputKeys,
  mutedOutputs,
  scopeTable = null,
}: {
  result: { error: string; errorCode?: string }
  expression: string
  context: Record<string, unknown>
  rowCount: number | null
  benchInputKeys: ReadonlySet<string>
  mutedOutputs: ReadonlyMap<string, MutedPreviewKind>
  scopeTable?: {
    rows: ReadonlyArray<unknown>
    columns: ReadonlySet<string>
  } | null
}): FormulaResult {
  if (!result.errorCode || !MISSING_IDENTIFIER_CODES.has(result.errorCode)) {
    return { error: result.error, errorCode: result.errorCode }
  }
  const missing = referencedIdentifiers(expression).filter(
    (name) => !holdsValue(context[name], rowCount),
  )
  const kinds: MutedPreviewKind[] = []
  const unexplained: string[] = []
  for (const name of missing) {
    const muted = mutedOutputs.get(name)
    if (muted) {
      kinds.push(muted)
    } else if (scopeTable?.columns.has(name)) {
      const filled = scopeTable.rows.every(
        (row) =>
          typeof row === 'object' &&
          row !== null &&
          cellFilled(Reflect.get(row, name)),
      )
      kinds.push(filled ? 'preview' : 'awaiting')
    } else if (benchInputKeys.has(name) || STANDARD_VARIABLE.test(name)) {
      kinds.push('awaiting')
    } else {
      unexplained.push(name)
    }
  }
  if (missing.length > 0 && unexplained.length === 0) {
    return {
      error: result.error,
      errorCode: kinds.includes('awaiting')
        ? AWAITING_INPUT_ERROR_CODE
        : PREVIEW_UNAVAILABLE_ERROR_CODE,
    }
  }
  const names = unexplained.map((name) => `“${name}”`).join(', ')
  return {
    error:
      unexplained.length > 0
        ? t`A fórmula usa ${names}, que não vem de nenhuma entrada nem de um resultado anterior do método.`
        : t`A fórmula usa um valor que o método não fornece.`,
    errorCode: result.errorCode,
  }
}

export function mutedPreviewKind(
  result: FormulaResult,
): MutedPreviewKind | null {
  if (!result.error) return null
  if (result.errorCode === AWAITING_INPUT_ERROR_CODE) return 'awaiting'
  if (result.errorCode === PREVIEW_UNAVAILABLE_ERROR_CODE) return 'preview'
  return null
}
