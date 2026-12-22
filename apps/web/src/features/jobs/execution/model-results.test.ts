import { describe, expect, it } from 'vitest'

import { loadMathEngine } from '@calibra-facil/math-engine'
import {
  buildOfficialExecutionResults,
  compileMethodDraft,
} from '@calibra-facil/method-definition'
import { TEMPLATE_REGISTRY } from '@calibra-facil/method-templates'
import {
  formatCoverageFactor,
  formatEffectiveDegreesOfFreedom,
} from '@calibra-facil/shared/decimal'

import { benchPointReadout } from '@/features/jobs/bench/bench-model'
import { loadMethodEvaluator } from '@/features/methods/runtime/method-evaluator'
import type { MethodInputField } from '@/features/methods/runtime/types'

import {
  buildExecutionSources,
  formulaResultsOf,
  getCalculationFormulas,
  getDisplayedFormulaResults,
} from './formulas'
import type { JobData } from './types'

const engine = await loadMathEngine()
const evaluator = await loadMethodEvaluator()

const MODEL_TEMPLATES = [
  { key: 'humidity-magnus', model: 'erro_ur', table: 'pontos_umidade' },
  { key: 'volume-glassware', model: 'volume_v0', table: 'determinacoes' },
] as const

function setup(templateKey: (typeof MODEL_TEMPLATES)[number]['key']) {
  const template = TEMPLATE_REGISTRY[templateKey]
  const compiled = compileMethodDraft(template.buildDraft(), {
    engine,
  })
  if (!compiled.ok) throw new Error(`${templateKey} does not compile`)
  const dataFields: MethodInputField[] = template.productDefinition.dataFields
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
      methodName: template.defaultName,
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
  const [scenario] = template.previewScenarios
  if (!scenario) throw new Error(`${templateKey} has no scenario`)
  const execution = evaluator.execute(
    compiled.method,
    buildExecutionSources({
      job,
      normalizedFormData: scenario.inputs,
      standardsData: [],
      selectedStandardIds: [],
      environment: { temperature: null, humidity: null, pressure: null },
      calibrationPhases: { blocks: {} },
    }),
  )
  const formulas = getCalculationFormulas(job)
  return { job, execution, formulas, dataFields }
}

describe('a measurement model shows its result while the method is executed', () => {
  for (const entry of MODEL_TEMPLATES) {
    it(`${entry.key}: value, U, k and ν_eff appear like any result`, () => {
      const { execution, formulas } = setup(entry.key)
      const recorded = execution.measurementModelResults.find(
        (model) => model.key === entry.model,
      )
      const [first] = recorded
        ? Array.isArray(recorded.result)
          ? recorded.result
          : [recorded.result]
        : []
      expect(first).toBeDefined()
      if (!first) return
      const results = formulaResultsOf({
        execution,
        formulas,
        assetBaseMeasurementUnit: null,
      })
      expect(results[entry.model]?.value).toEqual([first.value])
      expect(results[`${entry.model}:U`]?.value).toEqual([
        first.expandedUncertainty,
      ])
      expect(results[`${entry.model}:k`]?.value).toEqual([first.coverageFactor])
      expect(results[`${entry.model}:veff`]?.value).toEqual([
        first.effectiveDegreesOfFreedom,
      ])
      expect(results[`${entry.model}:veff`]?.displayValues).toEqual([
        formatEffectiveDegreesOfFreedom(first.effectiveDegreesOfFreedom),
      ])
      expect(results[`${entry.model}:uc`]?.value).toEqual([
        first.combinedStandardUncertainty,
      ])
      for (const result of Object.values(results)) {
        expect(result.error).toBeUndefined()
      }
    })

    it(`${entry.key}: the point panel shows the result, not "awaiting readings"`, () => {
      const { execution, formulas, dataFields } = setup(entry.key)
      const results = formulaResultsOf({
        execution,
        formulas,
        assetBaseMeasurementUnit: null,
      })
      const field = dataFields.find((item) => item.key === entry.table)
      const readout = benchPointReadout({
        point: { fieldKey: entry.table, rowIndex: 0 },
        field,
        rows: [{}],
        formulas,
        results,
        displayUnitFor: (unit) => unit ?? undefined,
      })
      expect(readout.waiting).toBe(false)
      expect(readout.value?.text).toBeTruthy()
      expect(readout.uncertainty?.value).toBeTruthy()
      const k = results[`${entry.model}:k`]?.value
      expect(readout.uncertainty?.k).toBe(
        formatCoverageFactor(Array.isArray(k) ? k[0] : k),
      )
      expect(readout.uncertainty?.degreesOfFreedom).toBe(
        results[`${entry.model}:veff`]?.displayValues?.[0],
      )
      expect(readout.uncertainty?.unit).toBe(
        formulas.find((formula) => formula.outputKey === `${entry.model}:U`)
          ?.unit,
      )
    })

    it(`${entry.key}: the saved result shows the same figures as the preview`, () => {
      const { execution, formulas } = setup(entry.key)
      const preview = formulaResultsOf({
        execution,
        formulas,
        assetBaseMeasurementUnit: null,
      })
      const official = getDisplayedFormulaResults({
        activeCalculationFormulas: formulas,
        assetBaseMeasurementUnit: null,
        formulaResults: preview,
        jobResults: JSON.parse(
          JSON.stringify(buildOfficialExecutionResults(execution)),
        ),
      })
      for (const suffix of ['', ':U', ':k', ':veff', ':uc']) {
        const key = `${entry.model}${suffix}`
        expect(official[key]?.displayValues, key).toEqual(
          preview[key]?.displayValues,
        )
      }
    })
  }
})
