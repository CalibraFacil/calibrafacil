import type {
  FormulaResult,
  ValidationResult,
} from '@/features/methods/runtime/types'
import { isAwaitingInputResult } from '@/features/jobs/execution'

/**
 * The one rule for what the bench calls an alert. The board's submit check
 * list and the bench's checklist (`benchWorksheetWarnings`) list it, the
 * bench's bottom bar counts that same list, and `countExecutionIssues` counts
 * it too, so the numbers can never disagree. A missing "not performed" reason
 * is not an alert on the bench: the submit gate refuses it, so the checklist
 * lists it with the blockers.
 *
 * An acceptance criterion is an alert when it could not be evaluated, or when
 * an error-severity criterion failed. A failed warning-severity criterion is
 * shown with the criteria (as a warning), never counted as an alert.
 */
export function isAcceptanceAlert(result: ValidationResult): boolean {
  return Boolean(result.error) || isFailedErrorCriterion(result)
}

function isFailedErrorCriterion(result: ValidationResult): boolean {
  return result.severity === 'error' && result.passed === false
}

/**
 * A formula in error is an alert; one still waiting for readings is an empty
 * worksheet, not an alert.
 */
export function isFormulaAlert(result: FormulaResult): boolean {
  return Boolean(result.error) && !isAwaitingInputResult(result)
}
