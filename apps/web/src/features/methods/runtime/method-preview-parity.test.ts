import { describe, expect, it } from 'vitest'

import { loadMathEngine } from '@calibra-facil/math-engine'
import {
  compileMethodDraft,
  runOfficialExecution,
  type CalibrationPhaseSnapshot,
  type MethodDraft,
  type MethodPreviewScenario,
} from '@calibra-facil/method-definition'
import { listTemplates, massBalance } from '@calibra-facil/method-templates'
import {
  canonicalUnitFor,
  denormalizeMethodDataForDisplay,
  normalizeMethodDataForStorage,
  unitKind,
  unitsForKind,
  type QuantityKind,
} from '@calibra-facil/shared/units'

import {
  buildExecutionMutationPayload,
  buildExecutionSources,
  normalizeExecutionFormData,
  type JobData,
} from '@/features/jobs/execution'

import { loadMethodEvaluator } from './method-evaluator'
import type { MethodInputField } from './types'

const engine = await loadMathEngine()
const evaluator = await loadMethodEvaluator()

type Case = {
  label: string
  draft: MethodDraft
  dataFields: MethodInputField[]
  scenarios: readonly MethodPreviewScenario[]
}

function fieldsOfDraft(draft: MethodDraft): MethodInputField[] {
  return draft.inputs.flatMap((input): MethodInputField[] => {
    if (input.kind === 'table') {
      return [
        {
          key: input.key,
          label: input.label,
          type: 'table',
          columns: input.columns.map((column) => ({
            key: column.key,
            label: column.label,
            type: column.type,
            ...(column.unit ? { unit: column.unit } : {}),
          })),
        },
      ]
    }
    if (input.kind === 'scalar') {
      return [{ key: input.key, label: input.label, type: 'number' }]
    }
    return []
  })
}

const NOMINALS = ['1', '2', '5', '10', '20', '50', '100', '200']

function massBalanceInputs(): Record<string, unknown> {
  return {
    pontos_indicacao: NOMINALS.map((nominal, index) => ({
      carga_nominal: nominal,
      valor_padrao: nominal,
      composicao: `peso ${nominal} g`,
      divisao: '0.001',
      incerteza_padrao_pesos: '0.0001',
      efeito_empuxo: '0.00001',
      deriva_pesos: '0.00005',
      antes_leitura_1: `${nominal}.00${index % 3}`,
      antes_leitura_2: `${nominal}.001`,
      antes_leitura_3: `${nominal}.002`,
      apos_leitura_1: `${nominal}.000`,
      apos_leitura_2: `${nominal}.001`,
      apos_leitura_3: `${nominal}.000`,
    })),
    repetibilidade: [
      {
        condicao: 'meia carga',
        leitura_1: '100.001',
        leitura_2: '100.002',
        leitura_3: '100.000',
        leitura_4: '100.001',
        leitura_5: '100.003',
        apos_leitura_1: '100.000',
        apos_leitura_2: '100.001',
        apos_leitura_3: '100.000',
        apos_leitura_4: '100.001',
        apos_leitura_5: '100.000',
      },
    ],
    excentricidade: ['A', 'B', 'C', 'D', 'E'].map((posicao, index) => ({
      posicao,
      antes: `100.00${index}`,
      apos: `100.00${index % 2}`,
    })),
    divisao_zero: '0.001',
    carga_excentricidade: '100',
  }
}

const massBalanceDraft = massBalance.buildDraft({ methodId: 6, version: 1 })

const CASES: Case[] = [
  ...listTemplates().map((template) => ({
    label: template.key,
    draft: template.buildDraft({ methodId: 1, version: 1 }),
    dataFields: template.productDefinition.dataFields,
    scenarios: template.previewScenarios,
  })),
  {
    label: 'mass-balance',
    draft: massBalanceDraft,
    dataFields: fieldsOfDraft(massBalanceDraft),
    scenarios: [
      { key: 'eight_points', label: '8 pontos', inputs: massBalanceInputs() },
    ],
  },
]

function baseUnitFor(dataFields: MethodInputField[]): string | null {
  const counts = new Map<QuantityKind, number>()
  for (const field of dataFields) {
    const units = [
      field.unit,
      ...(field.columns ?? []).map((column) => column.unit),
    ]
    for (const unit of units) {
      const kind = unitKind(unit)
      if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
  }
  const [kind] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
  if (!kind) return null
  return (
    unitsForKind(kind).find((unit) => unit !== canonicalUnitFor(kind)) ?? null
  )
}

function jobFor(
  compiledMethod: unknown,
  dataFields: MethodInputField[],
): JobData {
  return {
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
      compiledMethod,
      dataFields,
      formulas: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: null,
    results: null,
    assetSnapshot: null,
  }
}

function runParity(
  testCase: Case,
  compiledMethod: Parameters<typeof runOfficialExecution>[0],
  scenario: MethodPreviewScenario,
  baseUnit: string | null,
) {
  const job = jobFor(compiledMethod, testCase.dataFields)
  const manualFields = testCase.dataFields.filter(
    (field) => field.source !== 'asset_spec',
  )
  const phases: CalibrationPhaseSnapshot = scenario.calibrationPhases ?? {
    blocks: {},
  }
  const typed =
    denormalizeMethodDataForDisplay(
      scenario.inputs,
      testCase.dataFields,
      baseUnit,
    ) ?? {}
  const parsed = normalizeExecutionFormData({
    data: typed,
    manualFields,
    displayManualFields: manualFields,
    displayAssetSpecifications: null,
  })
  const browser = evaluator.execute(
    compiledMethod,
    buildExecutionSources({
      job,
      normalizedFormData:
        normalizeMethodDataForStorage(parsed, testCase.dataFields, baseUnit)
          .data ?? {},
      standardsData: [],
      selectedStandardIds: [],
      environment: { temperature: null, humidity: null, pressure: null },
      calibrationPhases: phases,
    }),
  )

  const payload = buildExecutionMutationPayload({
    selectedStandardIds: [],
    normalizedData: parsed,
    formulaResults: {},
    environment: undefined,
    calibrationLocation: { type: 'lab', addressText: '', notes: null },
    calibrationPhases: undefined,
  })
  const server = runOfficialExecution(compiledMethod, {
    data:
      normalizeMethodDataForStorage(payload.data, testCase.dataFields, baseUnit)
        .data ?? {},
    dataFields: testCase.dataFields,
    assetSpecifications: null,
    environmental: undefined,
    standards: null,
    calibrationPhases: phases,
    engine,
  }).execution

  expect(browser.calls).toEqual(server.calls)
  expect(browser.inputFingerprint).toBe(server.inputFingerprint)
  expect(browser.resultFingerprint).toBe(server.resultFingerprint)
  expect(browser.outputs).toEqual(server.outputs)
  expect(browser.calls.length).toBeGreaterThan(0)
  expect(
    browser.formulaResults.length + browser.measurementModelResults.length,
  ).toBeGreaterThan(0)
  expect(browser.ok).toBe(true)
}

describe('the browser preview and the official execution are one computation', () => {
  for (const testCase of CASES) {
    const compiled = compileMethodDraft(testCase.draft, { engine })

    it(`${testCase.label} compiles on the engine the browser loads`, () => {
      expect(compiled.ok).toBe(true)
    })
    if (!compiled.ok) continue

    const baseUnit = baseUnitFor(testCase.dataFields)
    it(`${testCase.label} has a base unit other than its canonical one to test`, () => {
      expect(baseUnit).not.toBeNull()
    })

    for (const scenario of testCase.scenarios) {
      it(`${testCase.label} / ${scenario.key}: same plan, same inputs, same fingerprints`, () => {
        runParity(testCase, compiled.method, scenario, null)
      })
      it(`${testCase.label} / ${scenario.key} typed in ${baseUnit}: the same exact conversion on both sides`, () => {
        runParity(testCase, compiled.method, scenario, baseUnit)
      })
    }
  }
})
