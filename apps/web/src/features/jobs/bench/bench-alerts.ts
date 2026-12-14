import type {
  FormulaResult,
  ValidationResult,
} from '@/features/methods/runtime/types'
import { isAwaitingInputResult } from '@/features/jobs/execution'

export function isAcceptanceAlert(result: ValidationResult): boolean {
  return Boolean(result.error) || isFailedErrorCriterion(result)
}

function isFailedErrorCriterion(result: ValidationResult): boolean {
  return result.severity === 'error' && result.passed === false
}

export function isFormulaAlert(result: FormulaResult): boolean {
  return Boolean(result.error) && !isAwaitingInputResult(result)
}
