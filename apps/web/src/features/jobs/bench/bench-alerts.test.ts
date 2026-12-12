import { describe, expect, it } from 'vitest'

import type {
  FormulaResult,
  ValidationResult,
} from '@/features/methods/runtime/types'
import { countExecutionIssues } from '../execute-page-helpers'
import { benchWorksheetWarnings } from '../board/board-submit-warnings'
import { isAcceptanceAlert, isFormulaAlert } from './bench-alerts'

function criterion(overrides: Partial<ValidationResult>): ValidationResult {
  return {
    leftExpression: 'E',
    operator: '<=',
    rightExpression: 'EMA',
    message: 'Erro dentro do EMA',
    severity: 'error',
    ...overrides,
  }
}

const criteria: ValidationResult[] = [
  criterion({ passed: false }),
  criterion({ severity: 'warning', passed: false, message: 'Aviso' }),
  criterion({ passed: true }),
  criterion({ error: 'variável ausente', message: 'Sem avaliação' }),
  criterion({}),
]

const formulas: Record<string, FormulaResult> = {
  ok: { value: 1 },
  broken: { error: 'divisão por zero' },
  waiting: { error: 'x', errorCode: 'AWAITING_INPUT' },
}

describe('the shared bench alert rule', () => {
  it('counts a criterion that failed with error severity or could not be evaluated', () => {
    expect(criteria.map(isAcceptanceAlert)).toEqual([
      true,
      false,
      false,
      true,
      false,
    ])
  })

  it('counts a formula in error, not one waiting for readings', () => {
    expect(isFormulaAlert(formulas.ok)).toBe(false)
    expect(isFormulaAlert(formulas.broken)).toBe(true)
    expect(isFormulaAlert(formulas.waiting)).toBe(false)
  })

  it('gives the bench count and the board list the same number (W2 review N1)', () => {
    const envWarnings = ['Temperatura fora da faixa (18 – 22 °C)']
    const count = countExecutionIssues({
      formulaResults: formulas,
      validationResults: criteria,
      envWarningCount: envWarnings.length,
      missingNotPerformedPhaseReasonCount: 0,
    })
    const lines = benchWorksheetWarnings({
      envWarnings,
      validationResults: criteria,
      formulaResults: formulas,
      formulas: [],
    })
    expect(lines).toHaveLength(count)
    expect(count).toBe(4)
  })

  it('does not list a failed warning-severity criterion on the board', () => {
    const lines = benchWorksheetWarnings({
      envWarnings: [],
      validationResults: [
        criterion({ severity: 'warning', passed: false, message: 'Aviso' }),
      ],
      formulaResults: {},
      formulas: [],
    })
    expect(lines).toEqual([])
  })
})
