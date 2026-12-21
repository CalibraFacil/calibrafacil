import { describe, expect, it } from 'vitest'

import {
  coverageOf,
  measurementModelForSaving,
  methodCoverageClaim,
  methodCoverageForSaving,
  methodCoverageWithClaim,
  methodCoverageWithMode,
  methodCoverageWithValue,
  switchCoverageMode,
  withClaimedProbability,
  withCoverageValue,
  withDegreesOfFreedomRule,
  withDominantContributionCoverage,
} from './measurement-model-forms'
import type { MethodDraftMeasurementModel } from './types'

const model: MethodDraftMeasurementModel = {
  key: 'erro',
  label: 'Erro',
  measurand: 'E',
  expression: 'x',
  coverageProbability: '0.9545',
  quantities: [
    {
      symbol: 'x',
      source: { kind: 'input', key: 'x' },
      uncertainty: { kind: 'standard', standardUncertainty: '0.1' },
    },
  ],
}

describe('a fixed coverage factor carries the probability it gives', () => {
  it('starts a model at k = 2 and 95.45 %, and edits each on its own', () => {
    const fixed = switchCoverageMode(model, 'factor')
    expect(coverageOf(measurementModelForSaving(fixed))).toEqual({
      mode: 'factor',
      value: '2',
      claimed: '0.9545',
    })
    const edited = withClaimedProbability(withCoverageValue(fixed, '3'), '0.99')
    expect(measurementModelForSaving(edited)).toMatchObject({
      coverageFactor: '3',
      coverageFactorProbability: '0.99',
    })
    expect(edited.coverageProbability).toBeUndefined()
  })

  it('drops the claim when the model goes back to a probability', () => {
    const back = switchCoverageMode(
      switchCoverageMode(model, 'factor'),
      'probability',
    )
    expect(back.coverageFactor).toBeUndefined()
    expect(back.coverageFactorProbability).toBeUndefined()
    expect(withClaimedProbability(back, '0.9')).toBe(back)
  })

  it('declares the method coverage with its probability', () => {
    const fixed = methodCoverageWithMode(undefined, 'factor')
    if (!fixed) throw new Error('no coverage')
    expect(methodCoverageForSaving(fixed)).toEqual({
      kind: 'factor',
      factor: '2',
      probability: '0.9545',
    })
    const edited = methodCoverageWithClaim(
      methodCoverageWithValue(fixed, '2,5'),
      '0,99',
    )
    expect(methodCoverageClaim(edited)).toBe('0,99')
    expect(methodCoverageForSaving(edited)).toEqual({
      kind: 'factor',
      factor: '2.5',
      probability: '0.99',
    })
  })
})

describe('a probability declares the rule of its degrees of freedom and the dominant case', () => {
  it('starts undecided and keeps each choice the builder sets', () => {
    expect(coverageOf(model)).toEqual({ mode: 'probability', value: '0.9545' })
    const decided = withDominantContributionCoverage(
      withDegreesOfFreedomRule(model, 'truncated'),
      'distribution_factor',
    )
    expect(measurementModelForSaving(decided)).toMatchObject({
      coverageProbability: '0.9545',
      degreesOfFreedomRule: 'truncated',
      dominantContributionCoverage: 'distribution_factor',
    })
  })

  it('drops both choices with a fixed factor, which takes neither', () => {
    const decided = withDegreesOfFreedomRule(
      withDominantContributionCoverage(model, 'student_t'),
      'fractional',
    )
    const fixed = switchCoverageMode(decided, 'factor')
    expect(fixed.degreesOfFreedomRule).toBeUndefined()
    expect(fixed.dominantContributionCoverage).toBeUndefined()
    expect(withDegreesOfFreedomRule(fixed, 'truncated')).toBe(fixed)
  })
})
