import { describe, expect, it } from 'vitest'

import { withFormatLocale } from '@calibra-facil/shared/format'

import {
  normalTakenCorrelations,
  declaresMeasurementModels,
  firstOrderInDoubt,
  measurementModelLabels,
  monteCarloVerdictPresentation,
  readMonteCarloValidation,
  runFigure,
  shareOfExpandedUncertainty,
  monteCarloFindingToConfirm,
  monteCarloJobActive,
  monteCarloJobStatusText,
  monteCarloRefusalText,
  type MonteCarloJobView,
  typeAExplanation,
} from './monte-carlo-model'

const record = {
  methodFingerprint: 'abc',
  scenariosFingerprint: 'def',
  engine: { engineVersion: '1.1.0', contractVersion: '1.1', moduleSha256: 'x' },
  significantDigits: 2,
  ranAt: '2026-12-21T12:00:00.000Z',
  ranBy: 'u1',
  verdict: 'optimistic',
  failures: [],
  runs: [
    {
      scenarioKey: 's',
      scenarioLabel: 'cg-19, exemplo 1',
      modelKey: 'v',
      modelLabel: 'Volume',
      unit: 'mL',
      row: null,
      request: {},
      outcome: {
        kind: 'run',
        expandedUncertainty: '0.03612347535169926',
        gumInterval: { low: '999.58631490514217', high: '999.65856185584557' },
        monteCarlo: {
          trials: '1210000',
          stabilized: true,
          symmetricInterval: { low: '999.585', high: '999.66' },
          againstGum: {
            dLow: '0.00124888',
            dHigh: '0.00124375',
            delta: '0.0005',
            deltaBasis: 'gum',
            standardErrorLow: '0.000059438',
            standardErrorHigh: '0.0000537869',
            sideLow: 'inside',
            sideHigh: 'inside',
            stateLow: 'beyond',
            stateHigh: 'beyond',
            verdict: 'notValidated',
          },
        },
        typeA: null,
        assessment: {
          outcome: 'optimistic',
          deltaBasis: 'gum',
          low: {
            direction: 'shorter',
            difference: '0.00124888',
            state: 'beyond',
          },
          high: {
            direction: 'shorter',
            difference: '0.00124375',
            state: 'beyond',
          },
        },
      },
    },
    {
      scenarioKey: 's',
      scenarioLabel: 'Exemplo',
      modelKey: 'f',
      modelLabel: 'Erro',
      unit: 'N',
      row: 0,
      request: {},
      outcome: {
        kind: 'run',
        expandedUncertainty: '0.5204091608058821',
        gumInterval: { low: '-0.3204091608058821', high: '0.7204091608058821' },
        monteCarlo: {
          trials: '2680000',
          stabilized: true,
          symmetricInterval: { low: '-0.373213', high: '0.772215' },
          againstGum: {
            dLow: '0.0528038',
            dHigh: '0.0518058',
            delta: '0.005',
            deltaBasis: 'gum',
            standardErrorLow: '0.001',
            standardErrorHigh: '0.001',
            sideLow: 'inside',
            sideHigh: 'inside',
            stateLow: 'beyond',
            stateHigh: 'beyond',
            verdict: 'notValidated',
          },
        },
        typeA: {
          quantities: [
            {
              symbol: 'F_i',
              readings: '3',
              degreesOfFreedom: '2',
              series: 'observations',
            },
            {
              symbol: 's_rep',
              readings: '1',
              degreesOfFreedom: '4',
              series: 'stated',
            },
          ],
          request: {},
          outcome: { kind: 'run', assessment: { outcome: 'validated' } },
          explains: true,
        },
        assessment: {
          outcome: 'optimistic',
          deltaBasis: 'gum',
          low: {
            direction: 'shorter',
            difference: '0.0528038',
            state: 'beyond',
          },
          high: {
            direction: 'shorter',
            difference: '0.0518058',
            state: 'beyond',
          },
        },
      },
    },
    {
      scenarioKey: 's',
      scenarioLabel: 'Exemplo',
      modelKey: 'f',
      modelLabel: 'Erro',
      row: 1,
      request: {},
      outcome: {
        kind: 'refused',
        code: 'ERR_WORK_EXCEEDED',
        params: { maximumTrials: '120000' },
      },
    },
  ],
}

function evidence(code: string, secondOrder?: { variance: string }) {
  return {
    previewResults: [
      {
        measurementModelResults: [
          { key: 'y', result: [{ diagnostics: [{ code }], secondOrder }] },
        ],
      },
    ],
  }
}

describe('the stored Monte Carlo validation, as the method page shows it', () => {
  it('reads each run with its two intervals, the direction at each endpoint and its outcome', () => {
    const view = readMonteCarloValidation(record)
    expect(view?.verdict).toBe('optimistic')
    expect(view?.runs[0]).toMatchObject({
      unit: 'mL',
      gum: { low: '999.58631490514217', high: '999.65856185584557' },
      monteCarlo: { low: '999.585', high: '999.66' },
      low: { direction: 'shorter', state: 'beyond' },
      delta: '0.0005',
      deltaBasis: 'gum',
      typeA: null,
      outcome: 'optimistic',
      problem: null,
    })
    expect(view?.runs[1]).toMatchObject({
      outcome: 'optimisticTypeA',
      low: { direction: 'shorter', state: 'beyond' },
    })
    expect(typeAExplanation(view?.runs[1]?.typeA ?? [])).toBe(
      'Aquém só pela avaliação Tipo A de “F_i” (3 leituras, ν = 2), “s_rep” (desvio-padrão de uma leitura, ν = 4): com a mesma incerteza-padrão tomada como normal, o intervalo y ± U passa.',
    )
    expect(view?.runs[2]?.problem).toContain('120000 ensaios')
    expect(readMonteCarloValidation({ ...record, verdict: 'maybe' })).toBeNull()
    expect(readMonteCarloValidation(null)).toBeNull()
  })

  it('states each figure two decimals finer than the certificate’s U, and each difference and δ as a share of U', () => {
    const [volume, force] = readMonteCarloValidation(record)?.runs ?? []
    if (!volume || !force) throw new Error('runs')
    expect(runFigure(volume, '999.58631490514217')).toBe('999,58631')
    expect(runFigure(volume, '0.0005')).toBe('0,00050')
    expect(shareOfExpandedUncertainty(volume, '0.0005')).toBe('1,4')
    expect(shareOfExpandedUncertainty(volume, '0.00124888')).toBe('3,5')
    expect(runFigure(force, '-0.373213')).toBe('-0,3732')
    expect(shareOfExpandedUncertainty(force, '0')).toBe('0,0')
  })

  it('asks the approver to confirm a current optimistic finding: through the t distribution of a Type A input always, any other only where the method is not in doubt, since a doubted one is refused', () => {
    const typeA = readMonteCarloValidation({
      ...record,
      verdict: 'optimisticTypeA',
    })
    const optimistic = readMonteCarloValidation({
      ...record,
      verdict: 'optimistic',
    })
    expect(monteCarloFindingToConfirm(typeA, 'abc', true)).toBe(
      'optimisticTypeA',
    )
    expect(monteCarloFindingToConfirm(typeA, 'abc', false)).toBe(
      'optimisticTypeA',
    )
    expect(monteCarloFindingToConfirm(typeA, 'other', true)).toBeNull()
    expect(monteCarloFindingToConfirm(optimistic, 'abc', false)).toBe(
      'optimistic',
    )
    expect(monteCarloFindingToConfirm(optimistic, 'abc', true)).toBeNull()
    expect(monteCarloFindingToConfirm(optimistic, 'other', false)).toBeNull()
    expect(
      monteCarloFindingToConfirm(
        readMonteCarloValidation({ ...record, verdict: 'validated' }),
        'abc',
        false,
      ),
    ).toBeNull()
    expect(
      monteCarloVerdictPresentation('optimistic', false).meaning,
    ).toContain('quem aprova confirma que o leu')
    expect(
      monteCarloVerdictPresentation('optimisticTypeA', true),
    ).toMatchObject({
      tone: 'warning',
    })
    expect(
      monteCarloVerdictPresentation('optimisticTypeA', true).meaning,
    ).toContain('confirme que leu esta diferença')
  })

  it('prints a negative endpoint with the minus sign of the locale', () => {
    const [, force] = readMonteCarloValidation(record)?.runs ?? []
    if (!force) throw new Error('run')
    expect(withFormatLocale('sv', () => runFigure(force, '-0.373213'))).toBe(
      '\u22120,3732',
    )
  })

  it('asks for the validation where a preview diagnostic doubts the first order, or where the first order vanishes and the second does not', () => {
    expect(firstOrderInDoubt(evidence('DIAG_SECOND_ORDER_SIGNIFICANT'))).toBe(
      true,
    )
    expect(
      firstOrderInDoubt(evidence('DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION')),
    ).toBe(true)
    expect(
      firstOrderInDoubt(
        evidence('DIAG_ZERO_COMBINED_UNCERTAINTY', { variance: '5e-11' }),
      ),
    ).toBe(true)
    expect(
      firstOrderInDoubt(
        evidence('DIAG_ZERO_COMBINED_UNCERTAINTY', { variance: '0' }),
      ),
    ).toBe(false)
    expect(firstOrderInDoubt(evidence('DIAG_COVERAGE_FACTOR_FIXED'))).toBe(
      false,
    )
    expect(firstOrderInDoubt(null)).toBe(false)
  })

  it('names the models whose correlated quantities have another declared distribution, which the second order and the simulation take as normal', () => {
    const correlated = (quantities: string[]) => ({
      code: 'DIAG_SECOND_ORDER_CORRELATED_INPUTS',
      params: { count: '1', quantities },
    })
    const evidenceWithCorrelations = {
      previewResults: [
        {
          measurementModelResults: [
            {
              key: 'y',
              result: [
                { diagnostics: [correlated(['a'])] },
                { diagnostics: [correlated(['a', 'b'])] },
              ],
            },
            { key: 'w', result: { diagnostics: [correlated([])] } },
            { key: 'z', result: { diagnostics: [] } },
          ],
        },
      ],
    }
    const models = normalTakenCorrelations(evidenceWithCorrelations)
    expect(models).toEqual([{ key: 'y', quantities: ['a', 'b'] }])
    expect(
      measurementModelLabels(
        { measurementModels: [{ key: 'y', label: 'Erro' }] },
        models.map(({ key }) => key),
      ),
    ).toEqual(['Erro'])
  })

  it('says in words what each outcome means and what to do, and refuses only where the diagnostics ask for the validation', () => {
    expect(monteCarloVerdictPresentation('optimistic', true)).toMatchObject({
      tone: 'critical',
    })
    expect(monteCarloVerdictPresentation('optimistic', true).meaning).toContain(
      'não pode ser aprovado',
    )
    expect(
      monteCarloVerdictPresentation('optimistic', false).meaning,
    ).toContain('não é recusada')
    expect(
      monteCarloVerdictPresentation('conservative', true).meaning,
    ).toContain('U maior')
    expect(
      monteCarloVerdictPresentation('notComparable', true).meaning,
    ).toContain('não é recusada')
    expect(
      monteCarloVerdictPresentation('inconclusive', true).meaning,
    ).toContain('pode ser aprovado')
    expect(monteCarloVerdictPresentation('validated', true).tone).toBe('ok')
    expect(declaresMeasurementModels({ measurementModels: [{}] })).toBe(true)
    expect(declaresMeasurementModels({ measurementModels: [] })).toBe(false)
  })
})

describe('the state of the last Monte Carlo validation asked of the server', () => {
  it('polls while queued or running, says how far the simulation is, and says why a run left nothing recorded', () => {
    const job = (status: string, extra: Partial<MonteCarloJobView> = {}) => ({
      status,
      slots: null,
      slotsDone: 0,
      maximumSeconds: null,
      failure: null,
      ...extra,
    })
    expect(monteCarloJobActive(job('QUEUED'))).toBe(true)
    expect(monteCarloJobActive(job('RUNNING'))).toBe(true)
    expect(monteCarloJobActive(job('COMPLETED'))).toBe(false)
    expect(monteCarloJobActive(null)).toBe(false)
    expect(
      monteCarloJobStatusText(job('RUNNING', { slots: 5, slotsDone: 2 }))?.text,
    ).toContain('2 de 5')
    expect(
      monteCarloJobStatusText(
        job('FAILED', { failure: 'too_many_slots', slots: 40 }),
      ),
    ).toMatchObject({ tone: 'critical' })
    expect(
      monteCarloJobStatusText(
        job('FAILED', { failure: 'too_many_slots', slots: 40 }),
      )?.text,
    ).toContain('40')
    expect(
      monteCarloJobStatusText(job('FAILED', { failure: 'method_changed' }))
        ?.text,
    ).toContain('O método mudou')
    expect(monteCarloJobStatusText(job('TIMED_OUT'))?.tone).toBe('warning')
    expect(
      monteCarloJobStatusText(job('QUEUED', { slots: 12, maximumSeconds: 120 }))
        ?.text,
    ).toContain(
      '12. Depois de começar, a validação leva no máximo cerca de 2 minutos',
    )
    expect(
      monteCarloJobStatusText(job('FAILED', { failure: 'too_costly' }))?.text,
    ).toContain('custa tanto por ensaio')
    expect(monteCarloJobStatusText(job('COMPLETED'))).toBeNull()
  })
})

describe('a validation refused before it runs', () => {
  const refused = (details: Record<string, unknown>) => ({
    payload: { code: 'method_monte_carlo_too_much_work', details },
  })

  it('says why in a sentence, with the count and the model the server names', () => {
    expect(
      monteCarloRefusalText(refused({ kind: 'too_many_slots', count: 40 })),
    ).toContain('40 resultados')
    expect(
      monteCarloRefusalText(refused({ kind: 'too_many_rows', count: 65 })),
    ).toContain('65 linhas')
    expect(
      monteCarloRefusalText(refused({ kind: 'too_many_scenarios', count: 9 })),
    ).toContain('9 cenários')
    expect(
      monteCarloRefusalText(
        refused({ kind: 'too_costly', count: 1, model: 'Erro' }),
      ),
    ).toContain('“Erro”')
    expect(
      monteCarloRefusalText({
        payload: { code: 'method_monte_carlo_not_compiled' },
      }),
    ).toContain('não compila')
    expect(monteCarloRefusalText(new Error('outra'))).toBeNull()
  })
})
