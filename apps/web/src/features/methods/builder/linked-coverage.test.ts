import { describe, expect, it } from 'vitest'

import {
  alignLinkedCoverage,
  coverageOf,
  linkedCoverageConflicts,
} from './measurement-model-forms'
import type { MethodDraftMeasurementModel } from './types'

type ModelCoverage =
  | {
      coverageProbability: string
      degreesOfFreedomRule: 'truncated' | 'fractional'
      dominantContributionCoverage?: 'student_t' | 'distribution_factor'
    }
  | { coverageFactor: string; coverageFactorProbability: string }

function model(
  key: string,
  coverage: ModelCoverage,
  reads: string[] = [],
): MethodDraftMeasurementModel {
  return {
    key,
    label: key.toUpperCase(),
    measurand: key,
    expression: 'x',
    ...coverage,
    quantities: [
      {
        symbol: 'x',
        source: { kind: 'input', key: 'x' },
        uncertainty: { kind: 'standard', standardUncertainty: '0.1' },
      },
      ...reads.map((target) => ({
        symbol: target,
        uncertainty: { kind: 'measurementModel' as const, key: target },
      })),
    ],
  }
}

const truncated = {
  coverageProbability: '0.9545',
  degreesOfFreedomRule: 'truncated' as const,
}

describe('linked models with different coverage, shown in the model editor where the conflict is made', () => {
  const models = [
    model('antes', truncated),
    model('apos', {
      coverageProbability: '0.95',
      degreesOfFreedomRule: 'truncated',
    }),
    model('mudanca', truncated, ['antes', 'apos']),
    model('solto', {
      coverageFactor: '2',
      coverageFactorProbability: '0.9545',
    }),
  ]

  it('names, on each model, the models evaluated with it that declare another coverage', () => {
    expect(linkedCoverageConflicts(models, 0)).toEqual([
      { key: 'apos', label: 'APOS' },
    ])
    expect(linkedCoverageConflicts(models, 1)).toEqual([
      { key: 'antes', label: 'ANTES' },
      { key: 'mudanca', label: 'MUDANCA' },
    ])
    expect(linkedCoverageConflicts(models, 2)).toEqual([
      { key: 'apos', label: 'APOS' },
    ])
  })

  it('leaves an unlinked model alone, whatever its coverage', () => {
    expect(linkedCoverageConflicts(models, 3)).toEqual([])
  })

  it('applies one model’s coverage to every model evaluated with it, and to no other', () => {
    const aligned = alignLinkedCoverage(models, 0)
    expect(aligned.map((item) => coverageOf(item))).toEqual([
      coverageOf(models[0]!),
      coverageOf(models[0]!),
      coverageOf(models[0]!),
      coverageOf(models[3]!),
    ])
    expect(
      aligned.map((_, index) => linkedCoverageConflicts(aligned, index)),
    ).toEqual([[], [], [], []])
  })

  it('treats a different dominant-contribution choice as the same coverage, as the compiler does', () => {
    const pair = [
      model('a', { ...truncated, dominantContributionCoverage: 'student_t' }),
      model('b', truncated, ['a']),
    ]
    expect(linkedCoverageConflicts(pair, 1)).toEqual([])
  })
})
