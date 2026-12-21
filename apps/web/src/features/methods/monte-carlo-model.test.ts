import { describe, expect, it } from 'vitest'

import {
  declaresMeasurementModels,
  firstOrderInDoubt,
  monteCarloVerdictPresentation,
  readMonteCarloValidation,
} from './monte-carlo-model'

const record = {
  methodFingerprint: 'abc',
  scenariosFingerprint: 'def',
  engine: { engineVersion: '1.1.0', contractVersion: '1.1', moduleSha256: 'x' },
  significantDigits: 2,
  ranAt: '2026-12-21T12:00:00.000Z',
  ranBy: 'u1',
  verdict: 'notValidated',
  failures: [],
  runs: [
    {
      scenarioKey: 's',
      scenarioLabel: 'Exemplo',
      modelKey: 'y',
      modelLabel: 'Erro',
      row: 1,
      request: {},
      outcome: {
        kind: 'run',
        gumInterval: { low: '-19.6', high: '19.6' },
        monteCarlo: {
          trials: '1000000',
          stabilized: true,
          symmetricInterval: { low: '-16.9', high: '16.9' },
          againstGum: {
            dLow: '2.7',
            dHigh: '2.7',
            delta: '0.5',
            standardErrorLow: '0.01',
            standardErrorHigh: '0.01',
            verdict: 'notValidated',
          },
        },
      },
    },
    {
      scenarioKey: 's',
      scenarioLabel: 'Exemplo',
      modelKey: 'y',
      modelLabel: 'Erro',
      row: 2,
      request: {},
      outcome: {
        kind: 'refused',
        code: 'ERR_WORK_EXCEEDED',
        params: { maximumTrials: '120000' },
      },
    },
  ],
}

describe('the stored Monte Carlo validation, as the method page shows it', () => {
  it('reads each run with its two intervals, its differences and its verdict', () => {
    const view = readMonteCarloValidation(record)
    expect(view?.verdict).toBe('notValidated')
    expect(view?.runs[0]).toMatchObject({
      row: 1,
      gum: { low: '-19.6', high: '19.6' },
      monteCarlo: { low: '-16.9', high: '16.9' },
      dLow: '2.7',
      delta: '0.5',
      verdict: 'notValidated',
    })
    expect(view?.runs[1]?.problem).toContain('120000 ensaios')
    expect(readMonteCarloValidation({ ...record, verdict: 'maybe' })).toBeNull()
    expect(readMonteCarloValidation(null)).toBeNull()
  })

  it('asks for the validation where a preview diagnostic doubts the first order', () => {
    const evidence = (code: string) => ({
      previewResults: [
        {
          measurementModelResults: [
            { key: 'y', result: [{ diagnostics: [{ code }] }] },
          ],
        },
      ],
    })
    expect(firstOrderInDoubt(evidence('DIAG_SECOND_ORDER_SIGNIFICANT'))).toBe(
      true,
    )
    expect(
      firstOrderInDoubt(evidence('DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION')),
    ).toBe(true)
    expect(firstOrderInDoubt(evidence('DIAG_COVERAGE_FACTOR_FIXED'))).toBe(
      false,
    )
    expect(firstOrderInDoubt(null)).toBe(false)
  })

  it('says in words what each verdict means and what to do', () => {
    expect(monteCarloVerdictPresentation('notValidated').meaning).toContain(
      'não pode ser aprovado',
    )
    expect(monteCarloVerdictPresentation('inconclusive').meaning).toContain(
      'pode ser aprovado',
    )
    expect(monteCarloVerdictPresentation('validated').tone).toBe('ok')
    expect(declaresMeasurementModels({ measurementModels: [{}] })).toBe(true)
    expect(declaresMeasurementModels({ measurementModels: [] })).toBe(false)
  })
})
