import { describe, expect, it } from 'vitest'

import type { SpcChartDetail } from '@/features/spc/types'
import { signalSeverityByIndex } from './control-chart'

function chartWithHits(
  hits: Array<{
    severity: 'trending' | 'out_of_control'
    pointIndices: number[]
  }>,
): SpcChartDetail {
  // Only the evaluation matters to the signal map.
  const chart: Pick<SpcChartDetail, 'lastEvaluation'> = {
    lastEvaluation: {
      engineVersion: '0.1.0',
      fingerprint: 'sha256:test',
      status: 'out_of_control',
      sampleSize: 24,
      limits: null,
      ruleHits: hits.map((hit, index) => ({
        rule: `rule_${index}`,
        description: 'Regra',
        ...hit,
      })),
      evaluatedAt: null,
    },
  }
  return Object.assign(Object.create(null), chart)
}

describe('signalSeverityByIndex', () => {
  it('maps each flagged reading to the severity of the rule that hit it', () => {
    const map = signalSeverityByIndex(
      chartWithHits([
        { severity: 'trending', pointIndices: [3, 4] },
        { severity: 'out_of_control', pointIndices: [23] },
      ]),
    )
    expect(map.get(3)).toBe('trending')
    expect(map.get(23)).toBe('out_of_control')
    expect(map.has(10)).toBe(false)
  })

  it('keeps a point hit by both kinds of rule as out of control, whatever the order', () => {
    const forward = signalSeverityByIndex(
      chartWithHits([
        { severity: 'trending', pointIndices: [7] },
        { severity: 'out_of_control', pointIndices: [7] },
      ]),
    )
    const backward = signalSeverityByIndex(
      chartWithHits([
        { severity: 'out_of_control', pointIndices: [7] },
        { severity: 'trending', pointIndices: [7] },
      ]),
    )
    expect(forward.get(7)).toBe('out_of_control')
    expect(backward.get(7)).toBe('out_of_control')
  })

  it('is empty for a chart that was never evaluated', () => {
    const chart: Pick<SpcChartDetail, 'lastEvaluation'> = {
      lastEvaluation: null,
    }
    expect(
      signalSeverityByIndex(Object.assign(Object.create(null), chart)).size,
    ).toBe(0)
  })
})
