import { t } from '@lingui/core/macro'
import type { FormulaResult } from '@/features/methods/runtime/types'

/**
 * The `errorCode` a preview formula carries when it only waits for the bench:
 * the value it is missing is a reading, an environmental condition or a
 * standard not filled in yet, or the result of an earlier formula that is
 * itself waiting. Set by `classifyMissingIdentifier` at evaluation time.
 */
export const AWAITING_INPUT_ERROR_CODE = 'AWAITING_INPUT'

/**
 * The `errorCode` of a row-scoped formula whose readings ARE filled in but
 * which this screen's preview cannot evaluate: the local runtime does not bind
 * a table's bare column names (`rep_1`, `resolucao`) inside a row. The server
 * computes it when the readings are saved, so it is not a fault either.
 */
export const PREVIEW_UNAVAILABLE_ERROR_CODE = 'PREVIEW_UNAVAILABLE'

/** Why a muted preview formula has no value yet. */
export type MutedPreviewKind = 'awaiting' | 'preview'

/** Engine codes for "this formula names a value the context does not hold". */
const MISSING_IDENTIFIER_CODES: ReadonlySet<string> = new Set([
  'ERR_MISSING_INPUT',
  'ERR_UNKNOWN_IDENTIFIER',
])

/** Identifiers a standard contributes once selected (`std_<id>_…`). */
const STANDARD_VARIABLE = /^std_\d+_/

/**
 * A preview formula that only waits for a reading or an upstream result: not
 * a fault, just an empty worksheet. The bench shows it muted and does not
 * count it as an alert. Anything else (a name the method does not define, an
 * upstream formula that failed for real) stays an alert.
 */
export function isAwaitingInputResult(result: FormulaResult): boolean {
  return (
    Boolean(result.error) &&
    (result.errorCode === AWAITING_INPUT_ERROR_CODE ||
      result.errorCode === PREVIEW_UNAVAILABLE_ERROR_CODE)
  )
}

/** Variable names an expression reads (function names excluded). */
export function referencedIdentifiers(expression: string): string[] {
  const names = new Set<string>()
  for (const match of expression.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) {
    const rest = expression.slice((match.index ?? 0) + match[0].length)
    // A name followed by "(" is a function call, not a value.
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

/**
 * Decides whether a failed preview formula is waiting for the bench or is a
 * real fault. Only a missing-identifier failure can be muted, and only when
 * every value it lacks is explained:
 *
 * - a bench input still empty (`benchInputKeys`: the method's bindings to
 *   readings, tables and conditions; a standard's variables);
 * - for a row-scoped formula, a column of its table (`scopeTable`): waiting
 *   while a row lacks that cell, a preview limitation once every row has it;
 * - an earlier result that is itself muted (`mutedOutputs`).
 *
 * Anything else (a name the method does not define, an upstream formula that
 * failed for real) stays an alert, named.
 */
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
  /** Rows of the table a row-scoped formula runs over, else null. */
  rowCount: number | null
  benchInputKeys: ReadonlySet<string>
  mutedOutputs: ReadonlyMap<string, MutedPreviewKind>
  /** The rows and column keys of a row-scoped formula's table. */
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

/** The muted kind of a classified result, if it is muted. */
export function mutedPreviewKind(
  result: FormulaResult,
): MutedPreviewKind | null {
  if (!result.error) return null
  if (result.errorCode === AWAITING_INPUT_ERROR_CODE) return 'awaiting'
  if (result.errorCode === PREVIEW_UNAVAILABLE_ERROR_CODE) return 'preview'
  return null
}
