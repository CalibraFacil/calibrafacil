import { parseMeasurementInput } from '@calibra-facil/shared/calibration-format'
/**
 * UI-to-payload parsing for the accredited-scope (CMC) settings — the
 * schema-first `forms.ts` layer for this regulated workflow: every
 * coercion the dialog needs lives here, testable, with the final payload
 * validated against `AccreditedScopeLineSchema` before it leaves the client.
 */
import { format } from 'date-fns'
import { t } from '@lingui/core/macro'
import { AccreditedScopeLineSchema } from '@calibra-facil/schemas'
import type {
  AccreditedScopeLine,
  SaveAccreditedScopeLineInput,
} from '@calibra-facil/client-runtime'
import {
  accreditationBoundDay,
  QUANTITY_KIND_OPTIONS_PT,
  type QuantityKind,
} from '@calibra-facil/shared'
import { dateInputToIso } from '@/features/settings/organization-model'
import { formatLocalDay } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'

export interface ScopeLineFormState {
  quantityKind: QuantityKind
  rangeMin: string
  rangeMax: string
  rangeUnit: string
  cmcType: 'fixed' | 'linear'
  cmcA: string
  cmcB: string
  cmcUnit: string
  description: string
  validFrom: Date | undefined
  validUntil: Date | undefined
}

export const emptyScopeLineForm: ScopeLineFormState = {
  quantityKind: 'mass',
  rangeMin: '',
  rangeMax: '',
  rangeUnit: 'g',
  cmcType: 'fixed',
  cmcA: '',
  cmcB: '',
  cmcUnit: 'g',
  description: '',
  validFrom: undefined,
  validUntil: undefined,
}

/** Numeric parse of a typed value (pt-BR comma or point); null for anything else. */
function numberFromForm(value: string): number | null {
  return parseMeasurementInput(value)
}

/**
 * A stored vigência bound as the local-calendar Date the date picker holds:
 * the day the bound names (a legacy UTC-midnight start included), not the day
 * its instant falls on in the browser's zone.
 */
function boundToPickerDate(value: string | Date | null): Date | undefined {
  const day = accreditationBoundDay(value)
  if (!day) return undefined
  const [year, month, date] = day.split('-').map(Number)
  if (year === undefined || month === undefined || date === undefined) {
    return undefined
  }
  return new Date(year, month - 1, date)
}

export function canSaveScopeLine(form: ScopeLineFormState): boolean {
  return (
    numberFromForm(form.rangeMin) !== null &&
    numberFromForm(form.rangeMax) !== null &&
    numberFromForm(form.cmcA) !== null &&
    (form.cmcType === 'fixed' || numberFromForm(form.cmcB) !== null)
  )
}

export type ScopeLinePayloadResult =
  | { ok: true; payload: SaveAccreditedScopeLineInput }
  | { ok: false; error: string }

/**
 * Parse the dialog state into the save payload. Vigência bounds anchor like
 * the org-level window: validFrom at start-of-day, validUntil at
 * END-of-day so the stated last day stays inside the window. The result is
 * validated against `AccreditedScopeLineSchema`, so a payload the server
 * would reject never leaves the client silently.
 */
export function buildScopeLinePayload(
  form: ScopeLineFormState,
  editingId: number | null,
): ScopeLinePayloadResult {
  const rangeMin = numberFromForm(form.rangeMin)
  const rangeMax = numberFromForm(form.rangeMax)
  const cmcA = numberFromForm(form.cmcA)
  const cmcB = form.cmcType === 'linear' ? numberFromForm(form.cmcB) : null
  if (
    rangeMin === null ||
    rangeMax === null ||
    cmcA === null ||
    (form.cmcType === 'linear' && cmcB === null)
  ) {
    return { ok: false, error: t`Preencha faixa e CMC com valores numéricos` }
  }

  const candidate = {
    id: editingId ?? undefined,
    quantityKind: form.quantityKind,
    rangeMin,
    rangeMax,
    rangeUnit: form.rangeUnit,
    cmcType: form.cmcType,
    cmcA,
    cmcB,
    cmcUnit: form.cmcUnit,
    description: form.description.trim() || null,
    validFrom: form.validFrom
      ? dateInputToIso(format(form.validFrom, 'yyyy-MM-dd'), 'start') || null
      : null,
    validUntil: form.validUntil
      ? dateInputToIso(format(form.validUntil, 'yyyy-MM-dd'), 'end') || null
      : null,
  }

  const parsed = AccreditedScopeLineSchema.safeParse(candidate)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message
        ? translateUiText(parsed.error.issues[0].message)
        : t`Dados inválidos na linha de escopo`,
    }
  }
  return { ok: true, payload: parsed.data }
}

export function scopeLineToFormState(
  line: AccreditedScopeLine,
): ScopeLineFormState {
  const kind =
    QUANTITY_KIND_OPTIONS_PT.find(
      (option) => option.value === line.quantityKind,
    )?.value ?? 'mass'
  return {
    quantityKind: kind,
    rangeMin: String(line.rangeMin),
    rangeMax: String(line.rangeMax),
    rangeUnit: line.rangeUnit,
    cmcType: line.cmcType,
    cmcA: String(line.cmcA),
    cmcB: line.cmcB != null ? String(line.cmcB) : '',
    cmcUnit: line.cmcUnit,
    description: line.description ?? '',
    validFrom: boundToPickerDate(line.validFrom),
    validUntil: boundToPickerDate(line.validUntil),
  }
}

export function formatCmcExpression(line: AccreditedScopeLine): string {
  if (line.cmcType === 'linear') {
    return `${line.cmcA} ${line.cmcUnit} + ${line.cmcB ?? 0}·x`
  }
  return `${line.cmcA} ${line.cmcUnit}`
}

export function formatVigencia(line: AccreditedScopeLine): string | null {
  const from = boundToPickerDate(line.validFrom)
  const until = boundToPickerDate(line.validUntil)
  if (!from && !until) return null
  const fmt = (d: Date) => formatLocalDay(d)
  if (from && until) {
    const fromText = fmt(from)
    const untilText = fmt(until)
    return t`${fromText} a ${untilText}`
  }
  if (from) {
    const fromText = fmt(from)
    return t`a partir de ${fromText}`
  }
  if (until) {
    const untilText = fmt(until)
    return t`até ${untilText}`
  }
  return null
}
