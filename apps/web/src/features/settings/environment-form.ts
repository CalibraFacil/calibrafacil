import { t } from '@lingui/core/macro'

export interface LimitFormState {
  assetTypeId: number | null
  temperatureMin: string
  temperatureMax: string
  humidityMin: string
  humidityMax: string
  pressureMin: string
  pressureMax: string
}

export const emptyLimitForm: LimitFormState = {
  assetTypeId: null,
  temperatureMin: '',
  temperatureMax: '',
  humidityMin: '',
  humidityMax: '',
  pressureMin: '',
  pressureMax: '',
}

export type LimitDialogMode = 'default' | 'override'

/** An inline message when a pair of limits is inverted; nothing otherwise. */
export function rangeError(min: string, max: string): string | undefined {
  if (min === '' || max === '') return undefined
  return Number(min) > Number(max)
    ? t`O mínimo não pode ser maior que o máximo.`
    : undefined
}

/**
 * What the limits dialog may save.
 *
 * - A new exception needs its equipment type (the dialog used to default to
 *   "Padrão", which let it overwrite the unit's default).
 * - An exception with no limit says nothing: remove it to go back to the
 *   default.
 * - A default with no limit is meaningful, it is how a unit stops checking the
 *   environment, so it stays saveable (`clearsDefault`: the dialog spells the
 *   consequence out).
 */
export function evaluateLimitForm(
  form: LimitFormState,
  mode: LimitDialogMode,
  editing: boolean,
) {
  const errors = {
    temperature: rangeError(form.temperatureMin, form.temperatureMax),
    humidity: rangeError(form.humidityMin, form.humidityMax),
    pressure: rangeError(form.pressureMin, form.pressureMax),
  }
  const invalid = Boolean(
    errors.temperature || errors.humidity || errors.pressure,
  )
  const isNewOverride = mode === 'override' && !editing
  const missingType = isNewOverride && form.assetTypeId == null
  const empty =
    !form.temperatureMin &&
    !form.temperatureMax &&
    !form.humidityMin &&
    !form.humidityMax &&
    !form.pressureMin &&
    !form.pressureMax
  const emptyOverride = empty && mode === 'override'
  return {
    errors,
    isNewOverride,
    missingType,
    emptyOverride,
    clearsDefault: empty && mode === 'default',
    blocked: invalid || missingType || emptyOverride,
  }
}
