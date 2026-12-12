import {
  DECISION_RULE_KINDS,
  type DecisionRuleKind,
} from '@calibra-facil/shared/decision-rule'
import { describe, expect, it } from 'vitest'

import { decisionFromMargin } from '@/features/jobs/bench/bench-model'

import type { AdjustmentSummaryRow } from './types'
import { buildJobVerdictModel, decideJobPoints } from './verdict'

// The record's verdict band and the bench preview must never disagree: both
// judge a point with `decidePoint` under the method's rule (simple acceptance
// when it declares none, as the approval does) and use the same words.

function row(
  margin: number | null,
  uncertainty: number | null,
  phase: 'after' | 'before' = 'after',
): AdjustmentSummaryRow {
  return {
    key: `${phase}-${margin}-${uncertainty}`,
    point: 10,
    beforeReadings: [],
    afterReadings: [],
    beforeError: null,
    afterError: null,
    beforeMargin: phase === 'before' ? margin : null,
    afterMargin: phase === 'after' ? margin : null,
    beforeUncertainty: phase === 'before' ? uncertainty : null,
    afterUncertainty: phase === 'after' ? uncertainty : null,
  }
}

const U = 0.02
// Every zone of ILAC-G8: well inside, inside by less than U, outside by less
// than U, well outside, the limit itself, and a point with no U.
const CASES: Array<[number, number | null]> = [
  [0.5, U],
  [0.01, U],
  [0, U],
  [-0.01, U],
  [-0.5, U],
  [0.01, null],
]
const RULES: Array<DecisionRuleKind | null> = [...DECISION_RULE_KINDS, null]

function verdictFor(
  rows: AdjustmentSummaryRow[],
  decisionRule: DecisionRuleKind | null,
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

describe('record verdict ↔ bench decision parity', () => {
  it.each(RULES)(
    'judges every point exactly as the bench does under %s',
    (rule) => {
      for (const [margin, uncertainty] of CASES) {
        const [point] = decideJobPoints([row(margin, uncertainty)], rule)
        const bench = decisionFromMargin({
          margin,
          expandedUncertainty: uncertainty,
          rule,
        })
        expect(point).toEqual({ key: expect.any(String), ...bench })
      }
    },
  )

  it('uses the as-found margin and U when there is no as-left one', () => {
    const [point] = decideJobPoints(
      [row(0.01, U, 'before')],
      'guarded_acceptance',
    )
    expect(point?.label).toBe('Não conforme')
  })

  it('leaves a point without a margin unjudged', () => {
    expect(decideJobPoints([row(null, U)], 'non_binary')).toEqual([])
  })

  it('a guard band rejects a point inside the tolerance by less than U (it used to read "Conforme")', () => {
    const verdict = verdictFor(
      [row(0.5, U), row(0.01, U)],
      'guarded_acceptance',
    )
    expect(verdict.level).toBe('nao_conforme')
    expect(verdict.pointsWithin).toBe(1)
    expect(verdict.pointsOutOfTolerance).toBe(1)
    expect(verdict.decisionRule).toBe('guarded_acceptance')
  })

  it('the non-binary rule makes a conditional pass an "atenção", not a clean pass', () => {
    const verdict = verdictFor([row(0.5, U), row(0.01, U)], 'non_binary')
    expect(verdict.level).toBe('atencao')
    expect(verdict.pointsConditional).toBe(1)
    expect(verdict.pointDecisions.map((point) => point.label)).toEqual([
      'Conforme',
      'Conforme condicional',
    ])
  })

  it('a conditional fail is a non-conformity', () => {
    expect(verdictFor([row(-0.01, U)], 'non_binary').level).toBe('nao_conforme')
  })

  it('a method with no declared rule is judged by simple acceptance, like the approval', () => {
    const undeclared = verdictFor([row(0.01, U), row(0, U)], null)
    const simple = verdictFor([row(0.01, U), row(0, U)], 'simple_acceptance')
    expect(undeclared.level).toBe('conforme')
    expect(undeclared.pointsWithin).toBe(simple.pointsWithin)
    expect(undeclared.decisionRule).toBeNull()
  })

  it('a guard-band rule without U leaves the point undetermined (atenção)', () => {
    const verdict = verdictFor([row(0.5, null)], 'guarded_acceptance')
    expect(verdict.pointDecisions[0]?.label).toBe('Indeterminado')
    expect(verdict.level).toBe('atencao')
  })
})
