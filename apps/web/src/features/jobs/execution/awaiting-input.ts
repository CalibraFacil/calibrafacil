import type { FormulaResult } from '@/features/methods/runtime/types'

export const AWAITING_INPUT_ERROR_CODE = 'AWAITING_INPUT'

export function isAwaitingInputResult(result: FormulaResult): boolean {
  return Boolean(result.error) && result.errorCode === AWAITING_INPUT_ERROR_CODE
}
