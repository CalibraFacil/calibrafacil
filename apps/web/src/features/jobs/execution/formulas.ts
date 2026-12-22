import { t } from '@lingui/core/macro'
import { isMassMeasurementUnit } from '@calibra-facil/shared'
import type { MeasurementUnit } from '@calibra-facil/shared/units'
import {
  rootCauseOf,
  type CompiledMethodExecutionResult,
  type MethodDiagnostic,
} from '@calibra-facil/method-definition'
import type {
  FormulaResult,
  MethodFormula,
  ValidationResult,
} from '@/features/methods/runtime/types'
import type { MethodExecutionSources } from '@/features/methods/runtime/method-evaluator'
import type { MethodNameOf } from '@/features/methods/runtime/method-names'
import {
  isAwaitingDiagnostic,
  methodDiagnosticText,
} from '@/features/methods/runtime/method-diagnostic-messages'
import {
  formatDecimalValue,
  formatEffectiveDegreesOfFreedom,
  isDecimalValue,
} from '@calibra-facil/shared/decimal'
import { recordedResultSource } from '@calibra-facil/shared/measurement-report'
import {
  INFINITY,
  isModelResultList,
  modelKeyOf,
  modelResultFormulas,
  modelResultValues,
} from './model-results'
import {
  denormalizeMethodResultsForDisplay,
  resolveDisplayUnit,
} from '@calibra-facil/shared/units'
import {
  type CalibrationPhaseSnapshot,
  type EnvironmentalFormData,
  type JobData,
  type ReferenceStandard,
} from './types'
import {
  getOfficialCompiledExecution,
  readCompiledMethodSnapshot,
} from './official-execution'
import { AWAITING_INPUT_ERROR_CODE } from './awaiting-input'
import {
  buildEnvironmentPayload,
  buildSelectedStandardPayload,
} from './payload'
import { isPhaseActive } from './phases'

export function resolvePointDisplayUnit(
  baseMeasurementUnit: MeasurementUnit | null | undefined,
  pointUnit: MeasurementUnit | undefined,
): MeasurementUnit | undefined {
  const displayUnit = resolveDisplayUnit(baseMeasurementUnit, pointUnit)
  return isMassMeasurementUnit(displayUnit) ? displayUnit : pointUnit
}

export function buildExecutionSources({
  job,
  normalizedFormData,
  standardsData,
  selectedStandardIds,
  environment,
  calibrationPhases,
}: {
  job: JobData
  normalizedFormData: Record<string, unknown>
  standardsData: readonly ReferenceStandard[]
  selectedStandardIds: readonly number[]
  environment: EnvironmentalFormData
  calibrationPhases: CalibrationPhaseSnapshot
}): MethodExecutionSources {
  const standardsById = new Map(
    standardsData.map((standard) => [standard.id, standard]),
  )
  const standards = buildSelectedStandardPayload(
    [...selectedStandardIds],
    normalizedFormData,
  ).flatMap((standardId) => {
    const standard = standardsById.get(standardId)
    return standard ? [standard] : []
  })
  return {
    data: normalizedFormData,
    dataFields: job.methodSnapshot.dataFields,
    assetSpecifications: job.assetSnapshot?.specifications ?? null,
    environmental: buildEnvironmentPayload(environment),
    standards,
    calibrationPhases,
  }
}

export function getCalculationFormulas(job: JobData): MethodFormula[] {
  const compiled = readCompiledMethodSnapshot(job.methodSnapshot.compiledMethod)
  const formulas = (compiled?.formulas ?? []).map(
    (formula): MethodFormula => ({
      outputKey: formula.key,
      expression: formula.expression,
      scope: formula.scope,
      label: formula.label,
      unit: formula.outputUnit,
      reporting: formula.reporting,
      metadata: formula.metadata,
    }),
  )
  return [...formulas, ...modelResultFormulas(compiled?.measurementModels)]
}

export type CalculationCriterion = {
  key: string
  expression: string
  message: string
  severity: ValidationResult['severity']
  metadata?: Record<string, unknown>
}

export function getCalculationCriteria(job: JobData): CalculationCriterion[] {
  const compiled = readCompiledMethodSnapshot(job.methodSnapshot.compiledMethod)
  return (compiled?.acceptanceCriteria ?? []).map((criterion) => ({
    key: criterion.key,
    expression: criterion.expression,
    message: criterion.message,
    severity: criterion.severity === 'blocking' ? 'error' : 'warning',
    metadata: criterion.metadata,
  }))
}

export function filterActiveCalculationItems<
  T extends { metadata?: Record<string, unknown> },
>(items: T[], calibrationPhases: CalibrationPhaseSnapshot) {
  return items.filter((item) => isPhaseActive(item.metadata, calibrationPhases))
}

const FORMULA_PATH = /^formulas\.([^.]+)(?:\.\d+)?$/
const MODEL_PATH = /^measurementModels\.([^.]+)(?:\.\d+)?$/
const CRITERION_PATH = /^acceptanceCriteria\.([^.]+)$/
const TABLE_PATH = /^inputs\.([^.]+)$/

function groupBy(
  diagnostics: readonly MethodDiagnostic[],
  pattern: RegExp,
): Map<string, MethodDiagnostic[]> {
  const groups = new Map<string, MethodDiagnostic[]>()
  for (const diagnostic of diagnostics) {
    const key = pattern.exec(diagnostic.path ?? '')?.[1]
    if (!key) continue
    groups.set(key, [...(groups.get(key) ?? []), diagnostic])
  }
  return groups
}

function displayText(formula: MethodFormula, value: unknown): string {
  if (formula.reporting?.role === 'effective_degrees_of_freedom') {
    return formatEffectiveDegreesOfFreedom(value) ?? formatDecimalValue(value)
  }
  return formatDecimalValue(value)
}

function displayed(
  formula: MethodFormula,
  value: unknown,
): Pick<FormulaResult, 'displayValue' | 'displayValues'> {
  if (!Array.isArray(value))
    return { displayValue: displayText(formula, value) }
  const displayValues = value.map((item) => displayText(formula, item))
  return {
    displayValue:
      formula.reporting?.role === 'effective_degrees_of_freedom'
        ? `[${displayValues.join('; ')}]`
        : formatDecimalValue(value, { wrapArrays: true }),
    displayValues,
  }
}

function awaitingResult(
  diagnostics: readonly MethodDiagnostic[],
  nameOf?: MethodNameOf,
): FormulaResult {
  const [first] = diagnostics
  return {
    error: first
      ? methodDiagnosticText(first, 'operator', nameOf)
      : t`Aguardando leituras.`,
    errorCode: AWAITING_INPUT_ERROR_CODE,
  }
}

function rootCode(diagnostic: MethodDiagnostic): string {
  const root = rootCauseOf(diagnostic)
  if (!root) return diagnostic.code
  return root.kind === 'engine' ? root.error.code : AWAITING_INPUT_ERROR_CODE
}

function failureResult(
  diagnostics: readonly MethodDiagnostic[],
  nameOf?: MethodNameOf,
): FormulaResult {
  const blocking = diagnostics.find((item) => !isAwaitingDiagnostic(item))
  if (!blocking) return awaitingResult(diagnostics, nameOf)
  return {
    error: methodDiagnosticText(blocking, 'operator', nameOf),
    errorCode: rootCode(blocking),
  }
}

export function formulaResultsOf({
  execution,
  formulas,
  assetBaseMeasurementUnit,
  nameOf,
}: {
  execution: Pick<
    CompiledMethodExecutionResult,
    'outputs' | 'diagnostics' | 'measurementModelResults'
  >
  formulas: MethodFormula[]
  assetBaseMeasurementUnit: MeasurementUnit | null | undefined
  nameOf?: MethodNameOf
}): Record<string, FormulaResult> {
  const byFormula = groupBy(execution.diagnostics, FORMULA_PATH)
  const byModel = groupBy(execution.diagnostics, MODEL_PATH)
  const modelValues = modelResultValues(execution.measurementModelResults)
  const outputs = { ...execution.outputs, ...modelValues.outputs }
  const missingTables = new Set(
    execution.diagnostics
      .filter((item) => item.code === 'ROW_FORMULA_TABLE_INPUT_MISSING')
      .flatMap((item) => TABLE_PATH.exec(item.path ?? '')?.[1] ?? []),
  )
  const display =
    denormalizeMethodResultsForDisplay(
      outputs,
      formulas,
      assetBaseMeasurementUnit,
    ) ?? {}
  const results: Record<string, FormulaResult> = {}
  for (const formula of formulas) {
    const value = outputs[formula.outputKey]
    if (value !== undefined) {
      const rowNotes = modelValues.notes.get(formula.outputKey)
      const rowBudgets = modelValues.budgets.get(formula.outputKey)
      const rowStatements = modelValues.statements.get(formula.outputKey)
      results[formula.outputKey] = {
        value,
        ...displayed(formula, display[formula.outputKey] ?? value),
        ...(rowNotes ? { rowNotes } : {}),
        ...(rowBudgets ? { rowBudgets } : {}),
        ...(rowStatements ? { rowStatements } : {}),
      }
      continue
    }
    const model = modelKeyOf(formula)
    const diagnostics =
      (model === null
        ? byFormula.get(formula.outputKey)
        : byModel.get(model)) ?? []
    const table =
      formula.scope?.kind === 'table_row' ? formula.scope.tableKey : null
    if (diagnostics.length === 0 || (table && missingTables.has(table))) {
      results[formula.outputKey] = failureResult([], nameOf)
      continue
    }
    results[formula.outputKey] = failureResult(diagnostics, nameOf)
  }
  return results
}

export function criteriaResultsOf({
  execution,
  criteria,
  nameOf,
}: {
  execution: Pick<
    CompiledMethodExecutionResult,
    'acceptanceCriteriaResults' | 'diagnostics'
  >
  criteria: CalculationCriterion[]
  nameOf?: MethodNameOf
}): ValidationResult[] {
  const outcomes = new Map(
    execution.acceptanceCriteriaResults.map((item) => [item.key, item]),
  )
  const failures = groupBy(
    execution.diagnostics.filter(
      (item) => item.code === 'ACCEPTANCE_CRITERION_PREVIEW_FAILED',
    ),
    CRITERION_PATH,
  )
  return criteria.flatMap((criterion): ValidationResult[] => {
    const base = {
      key: criterion.key,
      expression: criterion.expression,
      message: criterion.message,
      severity: criterion.severity,
    }
    const outcome = outcomes.get(criterion.key)
    if (outcome) return [{ ...base, passed: outcome.passed }]
    const [failure] = failures.get(criterion.key) ?? []
    if (!failure || isAwaitingDiagnostic(failure)) {
      return [{ ...base, awaiting: true }]
    }
    return [
      {
        ...base,
        error: methodDiagnosticText(failure, 'operator', nameOf),
        errorCode: rootCode(failure),
      },
    ]
  })
}

export type ExecutionResultsSource = 'official' | 'unsaved_preview' | 'preview'

export function executionResultsSource({
  jobResults,
  unsavedEdits,
}: {
  jobResults: Record<string, unknown> | null
  unsavedEdits: boolean
}): ExecutionResultsSource {
  if (!getOfficialCompiledExecution(jobResults)) return 'preview'
  return unsavedEdits ? 'unsaved_preview' : 'official'
}

function isResultText(value: unknown): value is string {
  return (
    typeof value === 'string' && (isDecimalValue(value) || value === INFINITY)
  )
}

function isResultValue(value: unknown): value is string | string[] {
  return (
    isResultText(value) || (Array.isArray(value) && value.every(isResultText))
  )
}

export function getDisplayedFormulaResults({
  activeCalculationFormulas,
  assetBaseMeasurementUnit,
  formulaResults,
  jobResults,
  unsavedEdits = false,
}: {
  activeCalculationFormulas: MethodFormula[]
  assetBaseMeasurementUnit: MeasurementUnit | null | undefined
  formulaResults: Record<string, FormulaResult>
  jobResults: Record<string, unknown> | null
  unsavedEdits?: boolean
}): Record<string, FormulaResult> {
  if (
    executionResultsSource({ jobResults, unsavedEdits }) !== 'official' ||
    !jobResults
  ) {
    return formulaResults
  }

  const recorded = modelResultValues(
    recordedResultSource(jobResults).models.flatMap((model) =>
      isModelResultList(model.result)
        ? [
            {
              key: model.key,
              result: model.result,
              dominantDistribution: model.dominantDistribution,
            },
          ]
        : [],
    ),
  )
  const official: Record<string, string | string[]> = {}
  for (const formula of activeCalculationFormulas) {
    const value =
      recorded.outputs[formula.outputKey] ?? jobResults[formula.outputKey]
    if (isResultValue(value)) official[formula.outputKey] = value
  }
  const display =
    denormalizeMethodResultsForDisplay(
      official,
      activeCalculationFormulas,
      assetBaseMeasurementUnit,
    ) ?? {}
  const results: Record<string, FormulaResult> = {}
  for (const formula of activeCalculationFormulas) {
    const value = official[formula.outputKey]
    if (value === undefined) continue
    const rowNotes = recorded.notes.get(formula.outputKey)
    const rowBudgets = recorded.budgets.get(formula.outputKey)
    const rowStatements = recorded.statements.get(formula.outputKey)
    results[formula.outputKey] = {
      value,
      ...displayed(formula, display[formula.outputKey] ?? value),
      ...(rowNotes ? { rowNotes } : {}),
      ...(rowBudgets ? { rowBudgets } : {}),
      ...(rowStatements ? { rowStatements } : {}),
    }
  }
  return results
}
