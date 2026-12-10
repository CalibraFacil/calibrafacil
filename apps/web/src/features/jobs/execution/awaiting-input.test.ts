import { describe, expect, it } from 'vitest'

import type { MethodInputField } from '@/features/methods/runtime/types'
import { createMethodCalculationEngine } from '@/features/methods/runtime/math-runtime'
import {
  buildExecutionFormulaContext,
  evaluateExecutionFormulaResults,
  filterActiveCalculationItems,
  getCalculationFormulas,
  isAwaitingInputResult,
  previewFormulaErrorMessage,
  type JobData,
} from './index'
import {
  classifyMissingIdentifier,
  referencedIdentifiers,
} from './awaiting-input'

// The real engine (execution.test.ts mocks it): what matters here is the
// error code and identifier it reports for a missing value.

function inputField(overrides: Partial<MethodInputField>): MethodInputField {
  return { key: 'field', label: 'Campo', type: 'number', ...overrides }
}

function jobData(): JobData {
  return {
    id: 1,
    jobId: 'JOB-1',
    status: 'DRAFT',
    customerName: 'Cliente',
    assetName: 'Balança',
    assetTag: 'BAL-1',
    assetTypeId: 1,
    serviceName: 'Calibração',
    methodSnapshot: {
      methodId: 1,
      methodName: 'Método',
      methodVersion: 1,
      dataFields: [],
      formulas: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: null,
    results: null,
  }
}

describe('awaiting input: waiting for the bench vs. a real fault', () => {
  function evaluate(
    formulas: Array<{ outputKey: string; expression: string }>,
    formData: Record<string, unknown>,
  ) {
    const engine = createMethodCalculationEngine()
    const job = {
      ...jobData(),
      methodSnapshot: {
        ...jobData().methodSnapshot,
        dataFields: [inputField({ key: 'load' }), inputField({ key: 'tare' })],
        formulas,
      },
    } satisfies JobData
    const context = buildExecutionFormulaContext({
      job,
      normalizedFormData: formData,
      standardsData: [],
      selectedStandardIds: [],
      environment: { temperature: null, humidity: null, pressure: null },
    })
    return evaluateExecutionFormulaResults({
      engine,
      job,
      context,
      normalizedFormData: formData,
      activeCalculationFormulas: filterActiveCalculationItems(
        getCalculationFormulas(job),
        { blocks: {} },
      ),
      assetBaseMeasurementUnit: null,
    })
  }

  it('mutes a formula whose missing value is a reading still empty, and what depends on it', () => {
    const results = evaluate(
      [
        { outputKey: 'net', expression: 'load - tare' },
        { outputKey: 'double_net', expression: 'net * 2' },
      ],
      { load: 10 },
    )
    expect(results.net && isAwaitingInputResult(results.net)).toBe(true)
    expect(
      results.double_net && isAwaitingInputResult(results.double_net),
    ).toBe(true)
  })

  it('alerts on a name that is neither an input nor an earlier result', () => {
    const results = evaluate(
      [{ outputKey: 'net', expression: 'load - tara_typo' }],
      { load: 10, tare: 1 },
    )
    const net = results.net
    expect(net?.error).toBeTruthy()
    expect(net && isAwaitingInputResult(net)).toBe(false)
    expect(net && previewFormulaErrorMessage(net)).toContain('“tara_typo”')
  })

  it('alerts when the missing value is an earlier result that failed for real', () => {
    const results = evaluate(
      [
        { outputKey: 'net', expression: 'load - tara_typo' },
        { outputKey: 'double_net', expression: 'net * 2' },
      ],
      { load: 10, tare: 1 },
    )
    expect(
      results.double_net && isAwaitingInputResult(results.double_net),
    ).toBe(false)
  })
})

it('classifies only missing-identifier failures, by code and name', () => {
  const inputs = new Set(['load'])
  expect(
    classifyMissingIdentifier({
      result: { error: 'boom', errorCode: 'ERR_DIVISION_BY_ZERO' },
      expression: 'load / 0',
      context: {},
      rowCount: null,
      benchInputKeys: inputs,
      mutedOutputs: new Map(),
    }),
  ).toEqual({ error: 'boom', errorCode: 'ERR_DIVISION_BY_ZERO' })
  // An English "missing a required variable" message without the code is
  // not muted any more.
  expect(
    classifyMissingIdentifier({
      result: { error: 'Formula input is missing a required variable.' },
      expression: 'load * 2',
      context: {},
      rowCount: null,
      benchInputKeys: inputs,
      mutedOutputs: new Map(),
    }).errorCode,
  ).toBeUndefined()
  // A table column with an empty row is still waiting for that row.
  expect(
    classifyMissingIdentifier({
      result: { error: 'missing', errorCode: 'ERR_MISSING_INPUT' },
      expression: 'leituras_valor * 2',
      context: { leituras_valor: [1, 2] },
      rowCount: 3,
      benchInputKeys: new Set(['leituras_valor']),
      mutedOutputs: new Map(),
    }).errorCode,
  ).toBe('AWAITING_INPUT')
  expect(referencedIdentifiers('sqrt(a) + b_1 * 1e5 + max(c, d)')).toEqual([
    'a',
    'b_1',
    'c',
    'd',
  ])
})

it('a filled table cell the preview cannot read is a preview limitation, an empty one is waiting', () => {
  const scopeTable = {
    rows: [
      { rep_1: 1, resolucao: 0.1 },
      { rep_1: 2, resolucao: '' },
    ],
    columns: new Set(['rep_1', 'resolucao']),
  }
  const base = {
    result: { error: 'missing', errorCode: 'ERR_MISSING_INPUT' },
    context: {},
    rowCount: 2,
    benchInputKeys: new Set<string>(),
    mutedOutputs: new Map(),
    scopeTable,
  }
  const filled = classifyMissingIdentifier({ ...base, expression: 'rep_1 * 2' })
  expect(filled.errorCode).toBe('PREVIEW_UNAVAILABLE')
  expect(isAwaitingInputResult(filled)).toBe(true)
  expect(previewFormulaErrorMessage(filled)).toBe(
    'Sem prévia nesta tela: calculado ao salvar as leituras.',
  )
  expect(
    classifyMissingIdentifier({ ...base, expression: 'resolucao / 2' })
      .errorCode,
  ).toBe('AWAITING_INPUT')
  // A name outside the table is still a fault.
  expect(
    classifyMissingIdentifier({ ...base, expression: 'rep_1 + typo' })
      .errorCode,
  ).toBe('ERR_MISSING_INPUT')
})
