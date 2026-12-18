import { describe, expect, it } from 'vitest'

import { loadMathEngine } from '@calibra-facil/math-engine/client'
import {
  compileMethodDraft,
  type MethodDraft,
} from '@calibra-facil/method-definition'

import { loadMethodEvaluator } from '@/features/methods/runtime/method-evaluator'
import type { MethodInputField } from '@/features/methods/runtime/types'

import { AWAITING_INPUT_ERROR_CODE } from './awaiting-input'
import {
  buildExecutionSources,
  criteriaResultsOf,
  formulaResultsOf,
  getCalculationCriteria,
  getCalculationFormulas,
} from './formulas'
import type { JobData } from './types'

const engine = await loadMathEngine()
const evaluator = await loadMethodEvaluator()

const draft: MethodDraft = {
  id: 'live_results',
  version: 1,
  status: 'draft',
  name: 'Live results',
  inputs: [
    { kind: 'scalar', key: 'a', label: 'A', required: true },
    { kind: 'scalar', key: 'b', label: 'B', required: true },
  ],
  formulas: [
    { key: 'q', label: 'Quociente', expression: 'a / b', required: true },
    { key: 'r', label: 'Raiz', expression: 'sqrt(a)', required: true },
  ],
  measurementModels: [],
  acceptanceCriteria: [
    {
      key: 'q_limit',
      label: 'Limite',
      expression: 'q <= 10',
      severity: 'blocking',
      message: 'Quociente acima de 10',
    },
  ],
  previewScenarios: [],
  metadata: {},
}

const compiled = compileMethodDraft(draft, { engine })
if (!compiled.ok) throw new Error('the fixture method does not compile')

const dataFields: MethodInputField[] = [
  { key: 'a', label: 'A', type: 'number' },
  { key: 'b', label: 'B', type: 'number' },
]

const job: JobData = {
  id: 1,
  jobId: 'OS-1',
  status: 'IN_PROGRESS',
  customerName: null,
  assetName: null,
  assetTag: null,
  assetTypeId: null,
  serviceName: null,
  methodSnapshot: {
    methodId: 1,
    methodName: 'Método',
    methodVersion: 1,
    compiledMethod: compiled.method,
    dataFields,
    formulas: [],
    validations: [],
    uncertaintyParams: [],
  },
  data: null,
  results: null,
  assetSnapshot: null,
}

function evaluate(data: Record<string, unknown>) {
  const execution = evaluator.execute(
    compiled.ok ? compiled.method : never(),
    buildExecutionSources({
      job,
      normalizedFormData: data,
      standardsData: [],
      selectedStandardIds: [],
      environment: { temperature: null, humidity: null, pressure: null },
      calibrationPhases: { blocks: {} },
    }),
  )
  return {
    execution,
    formulas: formulaResultsOf({
      execution,
      formulas: getCalculationFormulas(job),
      assetBaseMeasurementUnit: null,
    }),
    criteria: criteriaResultsOf({
      execution,
      criteria: getCalculationCriteria(job),
    }),
  }
}

function never(): never {
  throw new Error('unreachable')
}

describe('live results of the compiled plan, on the real engine', () => {
  it('shows every value as exact decimal text, formatted without a float', () => {
    const { formulas, criteria, execution } = evaluate({ a: '1', b: '3' })
    expect(execution.calls.length).toBeGreaterThan(0)
    expect(formulas.q?.value).toBe('0.3333333333333333333333333333333333')
    expect(formulas.q?.displayValue).toBe('0,333333')
    expect(formulas.r?.value).toBe('1')
    expect(criteria).toEqual([
      expect.objectContaining({ key: 'q_limit', passed: true }),
    ])
  })

  it('keeps 0.1 + 0.2 apart from a binary sum', () => {
    const { formulas } = evaluate({ a: '0.3', b: '3' })
    expect(formulas.q?.value).toBe('0.1')
  })

  it('reports a value the operator has not typed yet as awaiting, not as an error', () => {
    const { formulas, criteria } = evaluate({ a: '4' })
    expect(formulas.q?.errorCode).toBe(AWAITING_INPUT_ERROR_CODE)
    expect(formulas.r?.value).toBe('2')
    expect(criteria[0]?.awaiting).toBe(true)
    expect(criteria[0]?.error).toBeUndefined()
  })

  it('explains a division by zero in the operator language', () => {
    const { formulas, criteria } = evaluate({ a: '4', b: '0' })
    expect(formulas.q?.errorCode).toBe('ERR_DIVISION_BY_ZERO')
    expect(formulas.q?.error).toBe(
      'Os valores informados levam a uma divisão por zero; confira as leituras.',
    )
    expect(criteria[0]?.error).toBe(formulas.q?.error)
  })

  it('explains a value outside a function domain with the value written exactly', () => {
    const { formulas } = evaluate({ a: '-2', b: '1' })
    expect(formulas.r?.errorCode).toBe('ERR_DOMAIN')
    expect(formulas.r?.error).toBe(
      'O valor -2 está fora do domínio de sqrt; confira as leituras.',
    )
  })

  it('fails a blocking criterion with the method author’s message', () => {
    const { criteria, execution } = evaluate({ a: '50', b: '2' })
    expect(criteria[0]).toMatchObject({ passed: false, severity: 'error' })
    expect(execution.ok).toBe(false)
  })
})
