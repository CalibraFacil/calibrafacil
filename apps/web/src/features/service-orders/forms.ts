import { t } from '@lingui/core/macro'
import { CreateServiceOrderSchema } from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { parseMoneyToCents } from '@calibra-facil/shared/money'
import type { CreateServiceOrderInput as ClientRuntimeCreateServiceOrderInput } from '@calibra-facil/client-runtime'

import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

type ServiceOrderIntakeType =
  | 'counter'
  | 'carrier'
  | 'third_party'
  | 'internal'
  | 'warranty_return'
type ServiceOrderPriority = 'normal' | 'urgent' | 'contract' | 'warranty'
type ServiceOrderDeliveryMethod =
  | 'pickup_at_lab'
  | 'ship_to_client'
  | 'third_party_pickup'

export type ServiceOrderFormData = {
  customerId: number | null
  assetId: number | null
  intakeType: ServiceOrderIntakeType
  isExternalService: boolean
  priority: ServiceOrderPriority
  deliveryMethod: ServiceOrderDeliveryMethod
  claimedDefect: string
  intakeCondition: string
  accessories: string
  removedSealingMarkNumber: string
  invoiceRemittanceNumber: string
  invoiceRemittanceKey: string
  carrierName: string
  carrierDocument: string
  thirdPartyName: string
  thirdPartyDocument: string
  thirdPartyPhone: string
  clientVisibleNotes: string
  internalNotes: string
  evaluationFeeCents: string
}

export type ServiceOrderFormField = keyof ServiceOrderFormData
export type ServiceOrderCreatePayload = ClientRuntimeCreateServiceOrderInput

export function parseServiceOrderForm(
  data: ServiceOrderFormData,
): FeatureFormValidationResult<
  ServiceOrderCreatePayload,
  ServiceOrderFormField
> {
  const fieldErrors: Array<{ field: ServiceOrderFormField; message: string }> =
    []

  if (!data.customerId) {
    fieldErrors.push({ field: 'customerId', message: t`Selecione um cliente` })
  }
  if (!data.assetId) {
    fieldErrors.push({ field: 'assetId', message: t`Selecione um instrumento` })
  }
  if (!data.claimedDefect.trim()) {
    fieldErrors.push({
      field: 'claimedDefect',
      message: t`Informe o defeito reclamado`,
    })
  }
  if (!data.intakeCondition.trim()) {
    fieldErrors.push({
      field: 'intakeCondition',
      message: t`Informe a condição aparente de recebimento`,
    })
  }
  if (data.intakeType === 'carrier' && !data.carrierName.trim()) {
    fieldErrors.push({
      field: 'carrierName',
      message: t`Informe a transportadora`,
    })
  }
  if (data.intakeType === 'third_party' && !data.thirdPartyName.trim()) {
    fieldErrors.push({
      field: 'thirdPartyName',
      message: t`Informe o portador terceiro`,
    })
  }

  const evaluationFeeCents = parseCurrencyCents(data.evaluationFeeCents)
  if (evaluationFeeCents === 'invalid') {
    fieldErrors.push({
      field: 'evaluationFeeCents',
      message: t`Taxa de avaliação inválida`,
    })
  }

  const payload: ServiceOrderCreatePayload = {
    customerId: data.customerId ?? 0,
    assetId: data.assetId ?? 0,
    intakeType: data.intakeType,
    isExternalService: data.isExternalService,
    priority: data.priority,
    deliveryMethod: data.deliveryMethod,
    claimedDefect: data.claimedDefect.trim(),
    intakeCondition: data.intakeCondition.trim(),
    accessories: optionalText(data.accessories),
    removedSealingMarkNumber: optionalText(data.removedSealingMarkNumber),
    invoiceRemittanceNumber: optionalText(data.invoiceRemittanceNumber),
    invoiceRemittanceKey: optionalText(data.invoiceRemittanceKey),
    carrierName:
      data.intakeType === 'carrier' ? optionalText(data.carrierName) : null,
    carrierDocument:
      data.intakeType === 'carrier' ? optionalText(data.carrierDocument) : null,
    thirdPartyName:
      data.intakeType === 'third_party'
        ? optionalText(data.thirdPartyName)
        : null,
    thirdPartyDocument:
      data.intakeType === 'third_party'
        ? optionalText(data.thirdPartyDocument)
        : null,
    thirdPartyPhone:
      data.intakeType === 'third_party'
        ? optionalText(data.thirdPartyPhone)
        : null,
    clientVisibleNotes: optionalText(data.clientVisibleNotes),
    internalNotes: optionalText(data.internalNotes),
    evaluationFeeCents:
      evaluationFeeCents === 'invalid' ? 0 : evaluationFeeCents,
  }
  const parsed = CreateServiceOrderSchema.safeParse(payload)

  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, [
      'customerId',
      'assetId',
      'intakeType',
      'priority',
      'deliveryMethod',
      'claimedDefect',
      'intakeCondition',
      'accessories',
      'removedSealingMarkNumber',
      'invoiceRemittanceNumber',
      'invoiceRemittanceKey',
      'carrierName',
      'carrierDocument',
      'thirdPartyName',
      'thirdPartyDocument',
      'thirdPartyPhone',
      'clientVisibleNotes',
      'internalNotes',
      'evaluationFeeCents',
    ])
    if (!schemaErrors.success) {
      appendFieldErrors(
        fieldErrors,
        schemaErrors.fieldErrors.map((error) =>
          mapServiceOrderSchemaError(error),
        ),
      )
    }
  }

  if (fieldErrors.length > 0) {
    return {
      success: false,
      message: fieldErrors[0]?.message ?? t`Dados inválidos`,
      fieldErrors,
    }
  }

  if (!parsed.success) {
    return {
      success: false,
      message: translateUiText(
        parsed.error.issues[0]?.message ?? t`Dados inválidos`,
      ),
      fieldErrors,
    }
  }

  return { success: true, data: payload }
}

/**
 * How the counter form is submitted: `save` opens the new order,
 * `save-and-another` stays on the form for the next instrument of the same
 * customer (spec §3, "10 instruments at the counter").
 */
export type ServiceOrderSubmitIntent = 'save' | 'save-and-another'

/**
 * The form after "Salvar e abrir outra": the customer and the way the
 * instruments arrive (location, channel, carrier / bearer, return method,
 * priority, remittance invoice) stay, because they are the same for the whole
 * delivery. Everything that describes one instrument (which instrument, its
 * defect, condition, accessories, seal mark, evaluation fee and notes) is
 * cleared: a defect copied onto the next instrument's receipt would be false.
 */
export function nextInstrumentFormData(
  current: ServiceOrderFormData,
): ServiceOrderFormData {
  return {
    ...current,
    assetId: null,
    claimedDefect: '',
    intakeCondition: '',
    accessories: '',
    removedSealingMarkNumber: '',
    evaluationFeeCents: '',
    clientVisibleNotes: '',
    internalNotes: '',
  }
}

/**
 * Ctrl/⌘+Enter submits the counter form from any field (a textarea swallows a
 * plain Enter); adding Shift is "Salvar e abrir outra". Plain Enter in a
 * single-line field keeps the browser's implicit submit ("Salvar").
 */
export function submitIntentFromKey(event: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}): ServiceOrderSubmitIntent | null {
  if (event.key !== 'Enter') return null
  if (!event.ctrlKey && !event.metaKey) return null
  return event.shiftKey ? 'save-and-another' : 'save'
}

function optionalText(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// Blank is "no fee" (the field is optional); anything else must read as an
// amount, never a silent 0.
function parseCurrencyCents(value: string) {
  if (!value.trim()) return 0

  const parsed = parseMoneyToCents(value)
  return parsed.ok ? parsed.cents : 'invalid'
}

function appendFieldErrors<TField extends string>(
  errors: Array<{ field: TField; message: string }>,
  nextErrors: Array<{ field: TField; message: string }>,
) {
  for (const error of nextErrors) {
    if (!errors.some((item) => item.field === error.field)) {
      errors.push({ ...error, message: translateUiText(error.message) })
    }
  }
}

function mapServiceOrderSchemaError(error: {
  field: ServiceOrderFormField
  message: string
}) {
  if (error.field === 'customerId') {
    return { ...error, message: t`Selecione um cliente` }
  }
  if (error.field === 'assetId') {
    return { ...error, message: t`Selecione um instrumento` }
  }

  return error
}

/**
 * The evaluation start is stored as a single timestamp but edited as a date
 * (calendar popover) plus an "HH:mm" field, matching the date+time idiom used
 * elsewhere in the app. These helpers keep the split/join out of JSX.
 */
export type ServiceStartDraft = {
  date: Date | undefined
  time: string
}

function padTimeUnit(value: number): string {
  return String(value).padStart(2, '0')
}

export function serviceStartDraftFromIso(
  iso: string | null | undefined,
): ServiceStartDraft {
  if (!iso) return { date: undefined, time: '' }
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return { date: undefined, time: '' }

  return {
    date: parsed,
    time: `${padTimeUnit(parsed.getHours())}:${padTimeUnit(parsed.getMinutes())}`,
  }
}

/**
 * Joins the draft back into an ISO instant. Returns null when no date is set
 * (the field is optional and clearable); a blank time means midnight local.
 */
export function serviceStartDraftToIso(
  draft: ServiceStartDraft,
): string | null {
  if (!draft.date) return null

  const [hours, minutes] = draft.time.split(':')
  const combined = new Date(draft.date)
  combined.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0)

  return Number.isNaN(combined.getTime()) ? null : combined.toISOString()
}

/** True when the draft resolves to a different instant than what is stored. */
export function isServiceStartDirty(
  draft: ServiceStartDraft,
  storedIso: string | null | undefined,
): boolean {
  const next = serviceStartDraftToIso(draft)
  const stored = storedIso ? new Date(storedIso).toISOString() : null
  return next !== stored
}

/**
 * What a cloud command needs to know about this service order before it runs.
 *
 * Unlike a calibration job, a service order *can* be created offline
 * (`serviceOrders.create` is a queued local command). Two distinct states have
 * to be told apart, and the numeric `id` cannot do it — it falls back to a
 * stable local surrogate, so an order that only exists on this laptop looks
 * identical to one the cloud knows:
 *
 * - **No cloud identity yet** (`remoteId === null`): sending `deliver`,
 *   `sendQuote` or a document generation would address an order the server has
 *   never seen — a 404 at best, a duplicate at worst.
 * - **Known, but with queued local edits** (`syncState !== 'synced'`): the
 *   command would decide against the server's older snapshot.
 *
 * `remoteId === undefined` means the record came from the cloud read (the
 * browser), where neither state exists.
 */
export function serviceOrderCloudCommandTarget(order: unknown): {
  synced: boolean
  hasPendingLocalChanges: boolean
} {
  if (!order || typeof order !== 'object' || Array.isArray(order)) {
    return { synced: true, hasPendingLocalChanges: false }
  }

  const remoteId: unknown = Reflect.get(order, 'remoteId')
  const syncState: unknown = Reflect.get(order, 'syncState')

  // Absent field = cloud read; the order is canonical by definition.
  const synced = remoteId === undefined ? true : remoteId !== null

  return {
    synced,
    hasPendingLocalChanges:
      synced && typeof syncState === 'string' && syncState !== 'synced',
  }
}
