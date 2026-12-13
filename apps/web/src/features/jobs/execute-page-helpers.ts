import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import { formatAddressLine } from '@calibra-facil/shared/address'
import { denormalizeMethodDataForDisplay } from '@calibra-facil/shared/units'
import { type DatePickerPreset } from '@calibra-facil/ui/date-picker'
import {
  CALIBRATION_LOCATION_TYPES,
  formatCalibrationValue,
  isCalibrationPhaseMode,
  type AssetSpecificationFieldLike,
} from '@calibra-facil/shared'
import { validateCalibrationLocationForSubmit } from '@calibra-facil/schemas'
import type {
  MethodInputField,
  ValidationResult,
} from '@/features/methods/runtime/types'
import {
  canSubmitExecution,
  defaultCalibrationPhases,
  evaluateExecutionFormulaResults,
  DEFAULT_PHASE_MODE,
  formatLabAddress,
  phaseBlockKey,
  type CalibrationLocationSnapshot,
  type CalibrationLocationType,
  type CalibrationPhaseBlock,
  type CalibrationPhaseMode,
  type CalibrationPhaseSnapshot,
  type EffectiveLimits,
  type JobData,
} from '@/features/jobs/execution'
import { type ExecutionFormValues } from '@/features/jobs/execution-draft'
import { isAcceptanceAlert, isFormulaAlert } from './bench/bench-alerts'

const MS_PER_DAY = 1000 * 60 * 60 * 24

export function formatDateForInput(date: Date): string {
  // Local Y/M/D, not toISOString() — a local-midnight calendar date east of UTC
  // would otherwise shift to the previous day and record the wrong calibration date.
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** A preset whose label is read in the active language each time. */
function datePreset(
  label: MessageDescriptor,
  getDate: () => Date,
): DatePickerPreset {
  return {
    get label() {
      return i18n._(label)
    },
    getDate,
  }
}

export const PERFORMED_AT_PRESETS: readonly DatePickerPreset[] = [
  datePreset(msg`Hoje`, () => new Date()),
  datePreset(msg`Ontem`, () => new Date(Date.now() - MS_PER_DAY)),
  datePreset(msg`Há 3 dias`, () => new Date(Date.now() - 3 * MS_PER_DAY)),
  datePreset(msg`Há uma semana`, () => new Date(Date.now() - 7 * MS_PER_DAY)),
]

export function toAssetSpecificationFieldDefinition(
  field: MethodInputField,
): Array<AssetSpecificationFieldLike> {
  if (
    !field.assetSpecKey ||
    (field.type !== 'number' &&
      field.type !== 'text' &&
      field.type !== 'select')
  ) {
    return []
  }

  return [
    {
      key: field.assetSpecKey,
      type: field.type,
      unit: field.unit,
    },
  ]
}

export function toCalibrationPhaseMode(value: unknown): CalibrationPhaseMode {
  return isCalibrationPhaseMode(value) ? value : DEFAULT_PHASE_MODE
}

export function toCalibrationLocationType(
  value: unknown,
): CalibrationLocationType {
  return (
    CALIBRATION_LOCATION_TYPES.find((type) => type === value) ?? 'customer_site'
  )
}

export function toStringValue(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export function formatContextValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (
    typeof value === 'number' ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return String(value)
  }
  return JSON.stringify(value)
}

export function buildInitialCalibrationLocation(
  job: JobData,
): CalibrationLocationSnapshot {
  const existing = job.calibrationLocationSnapshot
  if (existing?.addressText) return existing
  const customerAddress = formatAddressLine(job.customerAddress)
  const labAddress = formatLabAddress(job)
  const type: CalibrationLocationType = customerAddress
    ? 'customer_site'
    : labAddress
      ? 'lab'
      : 'other'
  return {
    type,
    addressText:
      type === 'customer_site'
        ? customerAddress
        : type === 'lab'
          ? labAddress
          : '',
  }
}

/**
 * The worksheet as the server saved it: the values the bench opens a job
 * with (`ExecuteJobForm`), and the ones the board's submit check judges. One
 * loader, so the two can never check different worksheets. The back-date
 * reason is never persisted: a back-dated job asks for it again.
 */
export function executionInitialValues(job: JobData): ExecutionFormValues {
  return {
    formData:
      denormalizeMethodDataForDisplay(
        job.data ?? {},
        job.methodSnapshot.dataFields,
        job.assetSnapshot?.baseMeasurementUnit ?? null,
      ) ?? {},
    selectedStandardIds:
      job.standardsSnapshot && job.standardsSnapshot.length > 0
        ? job.standardsSnapshot
            .map((s) => Number(s.id))
            .filter((standardId) => Number.isFinite(standardId))
        : [],
    environment: {
      temperature: job.environmentalSnapshot?.temperature ?? null,
      humidity: job.environmentalSnapshot?.humidity ?? null,
      pressure: job.environmentalSnapshot?.pressure ?? null,
    },
    calibrationLocation: buildInitialCalibrationLocation(job),
    calibrationPhases: defaultCalibrationPhases(
      job.methodSnapshot.dataFields,
      job.calibrationPhaseSnapshot,
    ),
    // The persisted execution date (saved with the draft); otherwise empty,
    // so the operator makes a deliberate choice.
    performedAt: job.performedAt
      ? formatDateForInput(new Date(job.performedAt))
      : '',
    backdateReason: '',
    methodDeviations: job.methodDeviations ?? '',
  }
}

/**
 * The required readings and how many hold a value. A reading in a phase
 * marked "not performed" is not required (the submit gate skips it too).
 */
export function summarizeRequiredFields(
  manualFields: MethodInputField[],
  formData: Record<string, unknown>,
  calibrationPhases?: CalibrationPhaseSnapshot,
) {
  const requiredFields = manualFields.filter((field) => {
    if (!field.required) return false
    const blockKey = calibrationPhases ? phaseBlockKey(field) : null
    return !(
      blockKey && calibrationPhases?.blocks[blockKey]?.mode === 'not_performed'
    )
  })
  const completedRequiredFields = requiredFields.filter((field) => {
    const value = formData[field.key]
    return value !== undefined && value !== ''
  })
  const requiredCompletionPercent =
    requiredFields.length > 0
      ? Math.round(
          (completedRequiredFields.length / requiredFields.length) * 100,
        )
      : 100
  const requiredComplete =
    requiredFields.length > 0 &&
    completedRequiredFields.length >= requiredFields.length
  return {
    requiredFields,
    completedRequiredFields,
    requiredCompletionPercent,
    requiredComplete,
  }
}

/**
 * Whether "Enviar para revisão" can run, and the ONE thing to say next to it
 * when it cannot. The single source for the save bar: its counter counts the
 * same items (the calibration date, the location and every required reading),
 * and it turns green only when `canSubmit` is true, so the bar never reads
 * "complete" next to a blocker.
 */
export function executionSubmitGate({
  manualFields,
  formData,
  calibrationPhases,
  missingAssetSpecFields,
  calibrationLocation,
  missingNotPerformedPhaseReasons,
  performedAt,
  performedAtField,
}: {
  manualFields: MethodInputField[]
  formData: Record<string, unknown>
  calibrationPhases: CalibrationPhaseSnapshot
  missingAssetSpecFields: MethodInputField[]
  calibrationLocation: CalibrationLocationSnapshot
  missingNotPerformedPhaseReasons: CalibrationPhaseBlock[]
  /** The date input's value ('' when empty). */
  performedAt: string
  /** Which date field the parsed date rejects (`parseExecutionPerformedAt`). */
  performedAtField: 'performedAt' | 'backdateReason' | null
}): {
  canSubmit: boolean
  blockedReason: string | null
  /** The checklist the save bar counts: date + location + required readings. */
  done: number
  total: number
} {
  const meetsExecutionRequirements = canSubmitExecution({
    manualFields,
    formData,
    calibrationPhases,
    missingAssetSpecFields,
    calibrationLocation,
    missingNotPerformedPhaseReasons,
  })
  const dateDone = performedAt !== '' && performedAtField === null
  const locationDone =
    validateCalibrationLocationForSubmit(calibrationLocation) === null
  const readings = summarizeRequiredFields(
    manualFields,
    formData,
    calibrationPhases,
  )
  const missingReadings =
    readings.requiredFields.length - readings.completedRequiredFields.length

  const blockedReason = !performedAt
    ? t`informe a data da calibração.`
    : performedAtField === 'performedAt'
      ? t`corrija a data da calibração.`
      : performedAtField === 'backdateReason'
        ? t`explique o registro retroativo.`
        : missingAssetSpecFields.length > 0
          ? t`complete as especificações do instrumento.`
          : !locationDone
            ? t`informe o local da calibração.`
            : missingNotPerformedPhaseReasons.length > 0
              ? t`justifique as fases não executadas.`
              : missingReadings > 0
                ? plural(missingReadings, {
                    0: 'preencha as 0 leituras obrigatórias que faltam.',
                    one: 'preencha a leitura obrigatória que falta.',
                    other: 'preencha as # leituras obrigatórias que faltam.',
                  })
                : !meetsExecutionRequirements
                  ? t`preencha as leituras obrigatórias.`
                  : null

  return {
    canSubmit: meetsExecutionRequirements && dateDone,
    blockedReason,
    done:
      Number(dateDone) +
      Number(locationDone) +
      readings.completedRequiredFields.length,
    total: 2 + readings.requiredFields.length,
  }
}

export function countExecutionIssues({
  formulaResults,
  validationResults,
  envWarningCount,
  missingNotPerformedPhaseReasonCount,
}: {
  formulaResults: ReturnType<typeof evaluateExecutionFormulaResults>
  validationResults: ValidationResult[]
  envWarningCount: number
  missingNotPerformedPhaseReasonCount: number
}) {
  // The shared alert rule (`bench/bench-alerts.ts`): the board's submit check
  // lists exactly these.
  const formulaIssueCount =
    Object.values(formulaResults).filter(isFormulaAlert).length
  const acceptanceIssueCount =
    validationResults.filter(isAcceptanceAlert).length
  return (
    formulaIssueCount +
    acceptanceIssueCount +
    envWarningCount +
    missingNotPerformedPhaseReasonCount
  )
}

type EnvironmentQuantity = 'temperature' | 'humidity' | 'pressure'

const ENVIRONMENT_QUANTITIES: readonly EnvironmentQuantity[] = [
  'temperature',
  'humidity',
  'pressure',
]

/**
 * The quantities the method/lab set a limit for: approval checks each one
 * against it, so the bench must record all of them. Empty when no limit is
 * configured.
 */
export function limitedEnvironmentQuantities(
  envLimits: EffectiveLimits | null | undefined,
): EnvironmentQuantity[] {
  const limited: EnvironmentQuantity[] = []
  if (envLimits?.temperatureMin != null || envLimits?.temperatureMax != null) {
    limited.push('temperature')
  }
  if (envLimits?.humidityMin != null || envLimits?.humidityMax != null) {
    limited.push('humidity')
  }
  if (envLimits?.pressureMin != null || envLimits?.pressureMax != null) {
    limited.push('pressure')
  }
  return limited
}

/**
 * Whether step 4 shows as done (display only: submission does not depend on
 * it). With limits, every limited quantity is recorded and none is out of its
 * limit: one measurement out of three is not "conditions recorded". Without
 * limits nothing says which conditions the lab tracks, so any recorded
 * quantity counts (a lab that records only temperature is done).
 */
export function isEnvironmentStepComplete({
  environment,
  envLimits,
  envWarningCount,
}: {
  environment: ExecutionFormValues['environment']
  envLimits: EffectiveLimits | null | undefined
  envWarningCount: number
}): boolean {
  if (envWarningCount > 0) return false
  const limited = limitedEnvironmentQuantities(envLimits)
  return limited.length > 0
    ? limited.every((quantity) => environment[quantity] != null)
    : ENVIRONMENT_QUANTITIES.some((quantity) => environment[quantity] != null)
}

export function getEnvironmentStatus(
  envWarningCount: number,
  environment: ExecutionFormValues['environment'],
  envLimits?: EffectiveLimits | null,
) {
  if (envWarningCount > 0) return t`Fora do limite`
  if (isEnvironmentStepComplete({ environment, envLimits, envWarningCount })) {
    return t`Registrado`
  }
  return ENVIRONMENT_QUANTITIES.some(
    (quantity) => environment[quantity] != null,
  )
    ? t`Incompleto`
    : t`Pendente`
}

export function buildAssetSpecSummaryItems({
  displayAssetSpecFields,
  job,
  convertCanonicalValueToDisplayUnit,
}: {
  displayAssetSpecFields: MethodInputField[]
  job: JobData
  convertCanonicalValueToDisplayUnit: (
    value: unknown,
    unit?: string | null,
  ) => unknown
}) {
  return displayAssetSpecFields.map((field) => {
    const rawValue = field.assetSpecKey
      ? job.assetSnapshot?.specifications?.[field.assetSpecKey]
      : undefined
    const value = convertCanonicalValueToDisplayUnit(rawValue, field.unit)

    return {
      key: field.key,
      label: field.label,
      unit: field.unit,
      value:
        value !== null && value !== undefined && value !== ''
          ? formatCalibrationValue(value)
          : '-',
    }
  })
}
