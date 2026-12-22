import { useCallback, useDeferredValue, useMemo } from 'react'
import { type CertifiedValueOption } from '@/features/methods/runtime/table-input-renderer'
import type { MassCompositionOption } from '@/features/methods/runtime/mass-composition-utils'
import type { StandardCertifiedValueOption } from '@/features/methods/runtime/standard-value-utils'
import type { MethodEvaluator } from '@/features/methods/runtime/method-engine'
import type {
  FormulaResult,
  MethodFormula,
  MethodInputField,
  ValidationResult,
} from '@/features/methods/runtime/types'
import { normalizeMethodDataForStorage } from '@calibra-facil/shared/units'
import {
  buildCertifiedValueOptions,
  buildExecutionSources,
  buildMassCompositionOptions,
  buildStandardCertifiedValueOptions,
  criteriaResultsOf,
  executionResultsSource,
  filterActiveCalculationItems,
  formulaResultsOf,
  getCalculationCriteria,
  getCalculationFormulas,
  getDisplayedFormulaResults,
  getOfficialCompiledExecution,
  normalizeExecutionFormData,
  type CalibrationPhaseSnapshot,
  type JobData,
  type ReferenceStandard,
} from '@/features/jobs/execution'
import { type ExecutionFormValues } from '@/features/jobs/execution-draft'
import type {
  AssetBaseMeasurementUnit,
  useAssetUnitConversion,
} from './use-asset-unit-conversion'
import type { useExecutionFieldModel } from './use-execution-field-model'
import { glossaryNames } from '@/features/methods/runtime/method-names'
import { methodVariableGlossary } from '@/features/methods/variable-glossary'

type UnitConversion = ReturnType<typeof useAssetUnitConversion>

export function useExecutionCalculation({
  job,
  evaluator,
  standardsData,
  formData,
  selectedStandardIds,
  environment,
  calibrationPhases,
  assetBaseMeasurementUnit,
  assetSpecFields,
  manualFields,
  displayManualFields,
  displayAssetSpecifications,
  convertValueToDisplayUnit,
  displayUnitFor,
  unsavedEdits,
}: {
  job: JobData
  evaluator: MethodEvaluator
  standardsData: Array<ReferenceStandard>
  formData: Record<string, unknown>
  selectedStandardIds: number[]
  environment: ExecutionFormValues['environment']
  calibrationPhases: CalibrationPhaseSnapshot
  assetBaseMeasurementUnit: AssetBaseMeasurementUnit
  assetSpecFields: MethodInputField[]
  manualFields: MethodInputField[]
  displayManualFields: MethodInputField[]
  displayAssetSpecifications: ReturnType<
    typeof useExecutionFieldModel
  >['displayAssetSpecifications']
  convertValueToDisplayUnit: UnitConversion['convertValueToDisplayUnit']
  displayUnitFor: UnitConversion['displayUnitFor']
  unsavedEdits: boolean
}) {
  const normalizeFormData = useCallback(
    (data: Record<string, unknown>) =>
      normalizeExecutionFormData({
        data,
        manualFields,
        displayManualFields,
        displayAssetSpecifications,
      }),
    [displayAssetSpecifications, displayManualFields, manualFields],
  )

  const parsedFormData = useMemo(
    () => normalizeFormData(formData),
    [formData, normalizeFormData],
  )

  const normalizedFormData = useMemo(
    () =>
      normalizeMethodDataForStorage(
        parsedFormData,
        job.methodSnapshot.dataFields,
        assetBaseMeasurementUnit,
      ).data ?? {},
    [assetBaseMeasurementUnit, job.methodSnapshot.dataFields, parsedFormData],
  )

  const missingAssetSpecFields = useMemo(
    () =>
      assetSpecFields.filter((field) => {
        if (!field.required) return false
        const key = field.assetSpecKey
        if (!key) return true
        const value = job.assetSnapshot?.specifications?.[key]
        return value === null || value === undefined || value === ''
      }),
    [assetSpecFields, job.assetSnapshot],
  )

  const selectedStandardsMissingCertificatePdf = useMemo(() => {
    const standardsById = new Map(
      standardsData.map((standard) => [standard.id, standard]),
    )
    return selectedStandardIds
      .map((standardId) => standardsById.get(standardId))
      .filter((standard): standard is ReferenceStandard => {
        if (!standard) return false
        return !standard.certificateDocument
      })
  }, [selectedStandardIds, standardsData])

  const compiledMethod = useMemo(
    () => evaluator.readCompiledMethod(job.methodSnapshot.compiledMethod),
    [evaluator, job.methodSnapshot.compiledMethod],
  )

  const sources = useMemo(
    () =>
      buildExecutionSources({
        job,
        normalizedFormData,
        standardsData,
        selectedStandardIds,
        environment,
        calibrationPhases,
      }),
    [
      calibrationPhases,
      environment,
      job,
      normalizedFormData,
      selectedStandardIds,
      standardsData,
    ],
  )
  const deferredSources = useDeferredValue(sources)
  const calculating = deferredSources !== sources

  const execution = useMemo(
    () =>
      compiledMethod
        ? evaluator.execute(compiledMethod, deferredSources)
        : null,
    [compiledMethod, deferredSources, evaluator],
  )

  const officialExecution = useMemo(
    () => getOfficialCompiledExecution(job.results),
    [job.results],
  )
  const officialDiagnosticCount = Array.isArray(officialExecution?.diagnostics)
    ? officialExecution.diagnostics.length
    : 0
  const hasOfficialResults = officialExecution !== null
  const resultsSource = executionResultsSource({
    jobResults: job.results,
    unsavedEdits,
  })
  const calculationFormulas = useMemo<MethodFormula[]>(
    () => getCalculationFormulas(job),
    [job],
  )

  const activeCalculationFormulas = useMemo(
    () => filterActiveCalculationItems(calculationFormulas, calibrationPhases),
    [calculationFormulas, calibrationPhases],
  )

  const calculationCriteria = useMemo(() => getCalculationCriteria(job), [job])

  const activeCalculationCriteria = useMemo(
    () => filterActiveCalculationItems(calculationCriteria, calibrationPhases),
    [calculationCriteria, calibrationPhases],
  )

  const nameOf = useMemo(
    () =>
      glossaryNames(
        methodVariableGlossary({
          dataFields: job.methodSnapshot.dataFields,
          formulas: calculationFormulas,
        }),
      ),
    [calculationFormulas, job.methodSnapshot],
  )

  const formulaResults = useMemo(
    (): Record<string, FormulaResult> =>
      execution
        ? formulaResultsOf({
            execution,
            formulas: activeCalculationFormulas,
            assetBaseMeasurementUnit,
            nameOf,
          })
        : {},
    [activeCalculationFormulas, assetBaseMeasurementUnit, execution, nameOf],
  )

  const displayedFormulaResults = useMemo(
    () =>
      getDisplayedFormulaResults({
        activeCalculationFormulas,
        assetBaseMeasurementUnit,
        formulaResults,
        jobResults: job.results,
        unsavedEdits,
      }),
    [
      activeCalculationFormulas,
      assetBaseMeasurementUnit,
      formulaResults,
      job.results,
      unsavedEdits,
    ],
  )

  const validationResults = useMemo(
    (): ValidationResult[] =>
      execution
        ? criteriaResultsOf({
            execution,
            criteria: activeCalculationCriteria,
            nameOf,
          })
        : [],
    [activeCalculationCriteria, execution, nameOf],
  )

  const certifiedValueOptions = useMemo(
    (): CertifiedValueOption[] =>
      buildCertifiedValueOptions({
        standardsData,
        convertValueToDisplayUnit,
        displayUnitFor,
      }),
    [convertValueToDisplayUnit, displayUnitFor, standardsData],
  )

  const massCompositionOptions = useMemo(
    (): MassCompositionOption[] =>
      buildMassCompositionOptions({
        standardsData,
        convertValueToDisplayUnit,
        displayUnitFor,
      }),
    [convertValueToDisplayUnit, displayUnitFor, standardsData],
  )

  const standardCertifiedValueOptions = useMemo(
    (): StandardCertifiedValueOption[] =>
      buildStandardCertifiedValueOptions({
        standardsData,
        convertValueToDisplayUnit,
        displayUnitFor,
      }),
    [convertValueToDisplayUnit, displayUnitFor, standardsData],
  )

  return {
    parsedFormData,
    normalizedFormData,
    missingAssetSpecFields,
    selectedStandardsMissingCertificatePdf,
    compiledMethodMissing: compiledMethod === null,
    execution,
    calculating,
    officialExecution,
    officialDiagnosticCount,
    hasOfficialResults,
    resultsSource,
    activeCalculationFormulas,
    formulaResults,
    displayedFormulaResults,
    validationResults,
    certifiedValueOptions,
    massCompositionOptions,
    standardCertifiedValueOptions,
  }
}
