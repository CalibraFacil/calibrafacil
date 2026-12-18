import { t } from '@lingui/core/macro'
import { isMassMeasurementUnit } from '@calibra-facil/shared'
import { formatAddressLine } from '@calibra-facil/shared/address'
import { type MeasurementUnit } from '@calibra-facil/shared/units'
import { resolveDisplayUnit } from '@calibra-facil/shared/units'
import type {
  FormulaResult,
  MethodInputField,
} from '@/features/methods/runtime/types'
import { type CalibrationPhaseMode, type JobData } from './types'
import { resolvePointDisplayUnit } from './formulas'
import { isAwaitingInputResult } from './awaiting-input'

export function previewFormulaErrorMessage(result: FormulaResult): string {
  if (!result.error) return ''
  if (isAwaitingInputResult(result)) {
    return t`Aguardando entrada ou resultado dependente.`
  }
  return result.error
}

export function phaseModeLabel(mode: CalibrationPhaseMode) {
  switch (mode) {
    case 'before_only':
      return t`Somente antes`
    case 'after_only':
      return t`Somente após`
    case 'not_performed':
      return t`Não executado`
    case 'before_and_after':
    default:
      return t`Antes e após`
  }
}

export function formatLabAddress(job: JobData) {
  return formatAddressLine({
    street: job.labStreet,
    number: job.labNumber,
    complement: job.labComplement,
    locality: job.labLocality,
    city: job.labCity,
    subdivision: job.labSubdivision,
    postalCode: job.labPostalCode,
  })
}

export function resolveFieldForDisplay(
  field: MethodInputField,
  baseMeasurementUnit: MeasurementUnit | null | undefined,
): MethodInputField {
  if (!baseMeasurementUnit) {
    return field
  }

  return {
    ...field,
    unit: resolveDisplayUnit(baseMeasurementUnit, field.unit),
    weighingRangeResolver: field.weighingRangeResolver
      ? {
          ...field.weighingRangeResolver,
          pointUnit: resolvePointDisplayUnit(
            baseMeasurementUnit,
            field.weighingRangeResolver.pointUnit,
          ),
        }
      : field.weighingRangeResolver,
    columns: field.columns?.map((column) => ({
      ...column,
      unit: resolveDisplayUnit(baseMeasurementUnit, column.unit),
      massComposition: column.massComposition
        ? {
            ...column.massComposition,
            targetUnit:
              column.massComposition.targetUnit &&
              isMassMeasurementUnit(column.massComposition.targetUnit) &&
              isMassMeasurementUnit(baseMeasurementUnit)
                ? baseMeasurementUnit
                : column.massComposition.targetUnit,
          }
        : column.massComposition,
    })),
  }
}
