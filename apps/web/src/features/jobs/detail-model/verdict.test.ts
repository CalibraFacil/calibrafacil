import type {
  ConformityPoint,
  DecisionRule,
  PointDecision,
} from '@calibra-facil/shared/decision-rule'
import { describe, expect, it } from 'vitest'

import { pointDecisionView } from '@/features/jobs/bench/bench-model'

import type { AdjustmentSummaryRow } from './types'
import { buildJobVerdictModel, decideJobPoints } from './verdict'

const SPEC = {
  specification: 'EMT',
  conformanceProbabilityOnCertificate: false,
}
const GUARDED: DecisionRule = {
  kind: 'guarded_acceptance',
  guardBand: { basis: 'ilac_g8', multiplier: '1' },
  ...SPEC,
}
const NON_BINARY: DecisionRule = { ...GUARDED, kind: 'non_binary' }

function recorded(
  decision: PointDecision,
  conformanceProbability: string | null = '0.9',
): ConformityPoint {
  return {
    row: 0,
    value: '0',
    lowerLimit: '-1',
    upperLimit: '1',
    expandedUncertainty: '0.02',
    combinedStandardUncertainty: '0.01',
    decision,
    margin: '0.5',
    distribution: { kind: 'student_t', degreesOfFreedom: 'Infinity' },
    conformanceProbability,
    decisionRisk: '0.02275',
  }
}

function row(
  point: ConformityPoint | null,
  phase: 'after' | 'before' = 'after',
): AdjustmentSummaryRow {
  return {
    key: `${phase}-${point?.decision ?? 'none'}`,
    point: 10,
    beforeReadings: [],
    afterReadings: [],
    beforeError: null,
    afterError: null,
    beforeMargin: phase === 'before' ? (point?.margin ?? null) : null,
    afterMargin: phase === 'after' ? (point?.margin ?? null) : null,
    beforePoint: phase === 'before' ? point : null,
    afterPoint: phase === 'after' ? point : null,
    beforeUncertainty: null,
    afterUncertainty: null,
  }
}

function verdictFor(
  rows: AdjustmentSummaryRow[],
  decisionRule: DecisionRule | null,
) {
  return buildJobVerdictModel({
    acceptanceItems: [],
    adjustmentSummaryRows: rows,
    reviewHasData: true,
    reviewHasResults: true,
    standardsCount: 1,
    environmentWithinLimits: true,
    expandedUncertainty: '±0,02 g',
    decisionRule,
  })
}

describe('the record verdict reads the decisions recorded at submission', () => {
  it('shows each point as the bench labels the same decision, with its conformance probability', () => {
    const [point] = decideJobPoints([row(recorded('pass', '0.9759'))], GUARDED)
    expect(point).toEqual({
      key: expect.any(String),
      ...pointDecisionView({
        decision: 'pass',
        rule: GUARDED,
        conformanceProbability: '0.9759',
      }),
    })
    expect(point?.note).toBe('Probabilidade de conformidade 97,6 %.')
  })

  it('uses the as-found point when there is no as-left one', () => {
    const [point] = decideJobPoints([row(recorded('fail'), 'before')], GUARDED)
    expect(point?.label).toBe('Não conforme')
  })

  it('leaves a point that was not decided out', () => {
    expect(decideJobPoints([row(null)], NON_BINARY)).toEqual([])
  })

  it('a guard-band rejection makes the record non-conforming', () => {
    const verdict = verdictFor(
      [row(recorded('pass')), row(recorded('fail'))],
      GUARDED,
    )
    expect(verdict.level).toBe('nao_conforme')
    expect(verdict.pointsWithin).toBe(1)
    expect(verdict.pointsOutOfTolerance).toBe(1)
    expect(verdict.decisionRule).toEqual(GUARDED)
  })

  it('a conditional pass is an "atenção", not a clean pass, and a conditional fail a non-conformity', () => {
    const verdict = verdictFor(
      [row(recorded('pass')), row(recorded('conditional_pass'))],
      NON_BINARY,
    )
    expect(verdict.level).toBe('atencao')
    expect(verdict.pointsConditional).toBe(1)
    expect(
      verdictFor([row(recorded('conditional_fail'))], NON_BINARY).level,
    ).toBe('nao_conforme')
  })

  it('an undetermined point is an "atenção"', () => {
    const verdict = verdictFor([row(recorded('undetermined', null))], GUARDED)
    expect(verdict.pointDecisions[0]?.label).toBe('Indeterminado')
    expect(verdict.level).toBe('atencao')
  })
})
