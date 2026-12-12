import { describe, expect, it } from 'vitest'
import { judgeExecutionStandards } from '@calibra-facil/schemas'

import { AWAITING_INPUT_ERROR_CODE } from '@/features/jobs/execution/awaiting-input'

import {
  benchWorksheetWarnings,
  formulaProgress,
  savedStandardWarnings,
  submitChecklist,
  type BenchWarning,
} from './board-submit-warnings'

const NOW = new Date('2026-12-10T15:00:00.000Z')

describe('benchWorksheetWarnings (the bench alerts, as lines)', () => {
  it('lists the environment out of limits, failed criteria and formula errors', () => {
    const warnings = benchWorksheetWarnings({
      envWarnings: ['Temperatura fora da faixa (18 – 22 °C)'],
      validationResults: [
        {
          leftExpression: 'E',
          operator: '<=',
          rightExpression: 'EMA',
          message: 'Erro dentro do EMA',
          severity: 'error',
          passed: false,
        },
        {
          leftExpression: 'U',
          operator: '<=',
          rightExpression: 'EMA/3',
          message: 'Incerteza até um terço do EMA',
          severity: 'warning',
          passed: true,
        },
        {
          leftExpression: 'x',
          operator: '<=',
          rightExpression: 'y',
          message: 'Critério com erro',
          severity: 'error',
          error: 'variável ausente',
        },
      ],
      formulaResults: {
        mean: { error: 'divisão por zero' },
        ok: { value: 1 },
      },
      formulas: [{ outputKey: 'mean', label: 'Média' }],
    })

    expect(warnings.map((warning) => warning.message)).toEqual([
      'Temperatura fora da faixa (18 – 22 °C).',
      'Critério não atendido: Erro dentro do EMA',
      'Critério não avaliado: Critério com erro',
      'Erro no cálculo de Média: divisão por zero',
    ])
    expect(warnings.every((warning) => !warning.blocksSubmit)).toBe(true)
  })

  it('says nothing about a clean worksheet', () => {
    expect(
      benchWorksheetWarnings({
        envWarnings: [],
        validationResults: [],
        formulaResults: {},
        formulas: [],
      }),
    ).toEqual([])
  })
})

describe('savedStandardWarnings (the standards the submit would refuse)', () => {
  const active = [
    { id: 1, name: 'Massa 1 kg', nextCalibrationDate: '2027-06-30' },
    { id: 2, name: 'Massa 2 kg', nextCalibrationDate: '2026-11-30' },
  ]

  it('flags an expired certificate with the bench sentence, blocking the submit', () => {
    const warnings = savedStandardWarnings({
      selectedStandardIds: [1, 2],
      snapshot: null,
      activeStandards: active,
      activeListComplete: true,
      performedAt: NOW,
      now: NOW,
    })
    expect(warnings).toEqual([
      {
        id: 'standard-2',
        kind: 'standard',
        message:
          'Padrão Massa 2 kg não está mais válido (certificado vencido); a submissão será bloqueada até substituí-lo.',
        blocksSubmit: true,
      },
    ])
  })

  it('asks for the back-date reason when the standard expired after the work', () => {
    const warnings = savedStandardWarnings({
      selectedStandardIds: [2],
      snapshot: null,
      activeStandards: active,
      activeListComplete: true,
      performedAt: new Date('2026-11-20T12:00:00.000Z'),
      now: NOW,
    })
    expect(warnings.map((warning) => warning.message)).toEqual([
      'Padrão Massa 2 kg venceu depois da data da calibração; o envio exige justificar o registro retroativo na bancada.',
    ])
  })

  it('names a standard missing from the active list only when the list is complete', () => {
    const input = {
      selectedStandardIds: [9],
      snapshot: [{ id: 9, name: 'Termômetro T-9' }],
      activeStandards: active,
      performedAt: NOW,
      now: NOW,
    }
    expect(
      savedStandardWarnings({ ...input, activeListComplete: true }).map(
        (warning) => warning.message,
      ),
    ).toEqual([
      'Padrão Termômetro T-9 não está entre os padrões ativos; a submissão será bloqueada até substituí-lo.',
    ])
    expect(
      savedStandardWarnings({ ...input, activeListComplete: false }),
    ).toEqual([])
  })
})

describe('savedStandardWarnings agrees with the server judgement', () => {
  // The board cannot import `judgeExecutionStandards` (the schemas barrel
  // would pull it into the initial chunk), so this holds the two together:
  // for every date, a standard warns exactly when the submit would refuse it.
  const DAYS = [
    '2026-11-29',
    '2026-11-30',
    '2026-12-01',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
  ]
  const PERFORMED = [
    null,
    new Date('2026-11-30T02:30:00.000Z'), // 29/11 23:30 in São Paulo
    new Date('2026-11-30T15:00:00.000Z'),
    new Date('2026-12-01T02:59:00.000Z'), // still 30/11 in São Paulo
    new Date('2026-12-01T03:10:00.000Z'),
    new Date('2026-12-10T12:00:00.000Z'),
  ]

  it('refuses the same standards on every date', () => {
    for (const nextCalibrationDate of DAYS) {
      for (const performedAt of PERFORMED) {
        const facts = [
          {
            id: 1,
            name: 'Massa',
            status: 'ACTIVE',
            deletedAt: null,
            nextCalibrationDate,
            inScope: true,
          },
        ]
        const server = judgeExecutionStandards(
          { standardIds: [1], performedAt, today: NOW, mode: 'cloud' },
          facts,
        )
        const board = savedStandardWarnings({
          selectedStandardIds: [1],
          snapshot: null,
          activeStandards: [{ id: 1, name: 'Massa', nextCalibrationDate }],
          activeListComplete: true,
          performedAt,
          now: NOW,
        })
        const label = `${nextCalibrationDate} @ ${performedAt?.toISOString() ?? 'none'}`
        expect(board.length > 0, label).toBe(!server.ok)
        if (!server.ok) {
          expect(board[0]?.message, label).toContain(
            server.code === 'standard_expired'
              ? 'certificado vencido'
              : 'justificar o registro retroativo',
          )
        }
      }
    }
    // A standard the list does not hold is "not found" for the server.
    expect(
      judgeExecutionStandards(
        { standardIds: [9], performedAt: NOW, today: NOW, mode: 'cloud' },
        [],
      ).ok,
    ).toBe(false)
  })
})

function benchWarning(
  kind: BenchWarning['kind'],
  id: string,
  blocksSubmit = false,
): BenchWarning {
  return { id, kind, message: id, blocksSubmit }
}

describe('submitChecklist', () => {
  const gate = { canSubmit: true, done: 7, total: 7 }

  it('resolves every gate when nothing is missing or flagged', () => {
    const checks = submitChecklist({
      gate,
      warnings: [],
      standardsCount: 2,
      hasEnvironmentLimits: true,
      criteriaCount: 3,
      formulas: { total: 4, awaiting: 0 },
    })
    expect(checks.map((check) => [check.id, check.state, check.fact])).toEqual([
      ['required', 'ok', '7/7'],
      ['standards', 'ok', '2 padrões'],
      ['environment', 'ok', 'dentro da faixa'],
      ['criteria', 'ok', 'sem alertas'],
      ['formulas', 'ok', 'sem erros'],
    ])
  })

  it('puts each alert on its gate: a stale standard blocks, the rest warn', () => {
    const checks = submitChecklist({
      gate: { canSubmit: false, done: 5, total: 7 },
      warnings: [
        benchWarning('standard', 's1', true),
        benchWarning('environment', 'e1'),
        benchWarning('validation', 'v1'),
        benchWarning('validation', 'v2'),
        benchWarning('formula', 'f1'),
      ],
      standardsCount: 1,
      hasEnvironmentLimits: true,
      criteriaCount: 2,
      formulas: { total: 4, awaiting: 0 },
    })
    expect(checks.map((check) => [check.id, check.state, check.fact])).toEqual([
      ['required', 'blocked', '5/7'],
      ['standards', 'blocked', '1 padrão não vale'],
      ['environment', 'warning', '1 fora da faixa'],
      ['criteria', 'warning', '2 alertas'],
      ['formulas', 'warning', '1 com erro'],
    ])
  })

  it('says when there is nothing to judge instead of a false ✓', () => {
    const checks = submitChecklist({
      gate,
      warnings: [],
      standardsCount: 0,
      hasEnvironmentLimits: false,
      criteriaCount: 0,
      formulas: { total: 0, awaiting: 0 },
    })
    expect(checks.find((check) => check.id === 'standards')).toMatchObject({
      state: 'neutral',
      fact: 'nenhum vinculado',
    })
    expect(checks.find((check) => check.id === 'environment')).toMatchObject({
      state: 'neutral',
      fact: 'sem limites definidos',
    })
    // A method without acceptance criteria is not "criteria ok".
    expect(checks.find((check) => check.id === 'criteria')).toMatchObject({
      state: 'neutral',
      fact: 'sem critérios definidos',
    })
    expect(checks.find((check) => check.id === 'formulas')).toMatchObject({
      state: 'neutral',
      fact: 'sem cálculos neste método',
    })
  })

  it('vouches for no calculation or criterion before the results exist', () => {
    const none = submitChecklist({
      gate: { canSubmit: false, done: 2, total: 3 },
      warnings: [],
      standardsCount: 1,
      hasEnvironmentLimits: true,
      criteriaCount: 2,
      formulas: { total: 4, awaiting: 4 },
    })
    expect(
      none
        .filter((check) => check.id === 'criteria' || check.id === 'formulas')
        .map((check) => [check.id, check.state, check.fact]),
    ).toEqual([
      ['criteria', 'neutral', 'sem resultados ainda'],
      ['formulas', 'neutral', 'sem resultados ainda'],
    ])
    const partial = submitChecklist({
      gate: { canSubmit: false, done: 2, total: 3 },
      warnings: [],
      standardsCount: 1,
      hasEnvironmentLimits: true,
      criteriaCount: 0,
      formulas: { total: 4, awaiting: 1 },
    })
    expect(partial.find((check) => check.id === 'formulas')).toMatchObject({
      state: 'neutral',
      fact: '1 de 4 sem resultado',
    })
    expect(partial.find((check) => check.id === 'criteria')).toMatchObject({
      state: 'neutral',
      fact: 'sem critérios definidos',
    })
  })
})

describe('formulaProgress', () => {
  it('counts a calculation without a result or waiting for readings as pending', () => {
    expect(
      formulaProgress({
        formulas: [
          { outputKey: 'a' },
          { outputKey: 'b' },
          { outputKey: 'c' },
          { outputKey: 'd' },
        ],
        formulaResults: {
          a: { value: 1 },
          b: { error: 'divisão por zero' },
          c: { error: 'aguardando', errorCode: AWAITING_INPUT_ERROR_CODE },
        },
      }),
    ).toEqual({ total: 4, awaiting: 2 })
  })
})
