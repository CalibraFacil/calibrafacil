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
import {
  isAwaitingDiagnostic,
  methodDiagnosticText,
} from '@/features/methods/runtime/method-diagnostic-messages'
import {
  formatDecimalValue,
  isDecimalValue,
} from '@calibra-facil/shared/decimal'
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
  return (compiled?.formulas ?? []).map((formula) => ({
    outputKey: formula.key,
    expression: formula.expression,
    scope: formula.scope,
    label: formula.label,
    unit: formula.outputUnit,
    reporting: formula.reporting,
    metadata: formula.metadata,
  }))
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

function displayed(
  value: unknown,
): Pick<FormulaResult, 'displayValue' | 'displayValues'> {
  return {
    displayValue: formatDecimalValue(value, { wrapArrays: true }),
    ...(Array.isArray(value)
      ? { displayValues: value.map((item) => formatDecimalValue(item)) }
      : {}),
  }
}

function awaitingResult(
  diagnostics: readonly MethodDiagnostic[],
): FormulaResult {
  const [first] = diagnostics
  return {
    error: first
      ? methodDiagnosticText(first, 'operator')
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
): FormulaResult {
  const blocking = diagnostics.find((item) => !isAwaitingDiagnostic(item))
  if (!blocking) return awaitingResult(diagnostics)
  return {
    error: methodDiagnosticText(blocking, 'operator'),
    errorCode: rootCode(blocking),
  }
}

export function formulaResultsOf({
  execution,
  formulas,
  assetBaseMeasurementUnit,
}: {
  execution: Pick<CompiledMethodExecutionResult, 'outputs' | 'diagnostics'>
  formulas: MethodFormula[]
  assetBaseMeasurementUnit: MeasurementUnit | null | undefined
}): Record<string, FormulaResult> {
  const byFormula = groupBy(execution.diagnostics, FORMULA_PATH)
  const missingTables = new Set(
    execution.diagnostics
      .filter((item) => item.code === 'ROW_FORMULA_TABLE_INPUT_MISSING')
      .flatMap((item) => TABLE_PATH.exec(item.path ?? '')?.[1] ?? []),
  )
  const display =
    denormalizeMethodResultsForDisplay(
      execution.outputs,
      formulas,
      assetBaseMeasurementUnit,
    ) ?? {}
  const results: Record<string, FormulaResult> = {}
  for (const formula of formulas) {
    const value = execution.outputs[formula.outputKey]
    if (value !== undefined) {
      results[formula.outputKey] = {
        value,
        ...displayed(display[formula.outputKey] ?? value),
      }
      continue
    }
    const diagnostics = byFormula.get(formula.outputKey) ?? []
    const table =
      formula.scope?.kind === 'table_row' ? formula.scope.tableKey : null
    if (diagnostics.length === 0 || (table && missingTables.has(table))) {
      results[formula.outputKey] = failureResult([])
      continue
    }
    results[formula.outputKey] = failureResult(diagnostics)
  }
  return results
}

export function criteriaResultsOf({
  execution,
  criteria,
}: {
  execution: Pick<
    CompiledMethodExecutionResult,
    'acceptanceCriteriaResults' | 'diagnostics'
  >
  criteria: CalculationCriterion[]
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
        error: methodDiagnosticText(failure, 'operator'),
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

function isResultValue(value: unknown): value is string | string[] {
  return (
    (typeof value === 'string' && isDecimalValue(value)) ||
    (Array.isArray(value) &&
      value.every((item) => typeof item === 'string' && isDecimalValue(item)))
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

  const official: Record<string, string | string[]> = {}
  for (const formula of activeCalculationFormulas) {
    const value = jobResults[formula.outputKey]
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
    results[formula.outputKey] = {
      value,
      ...displayed(display[formula.outputKey] ?? value),
    }
  }
  return results
}
