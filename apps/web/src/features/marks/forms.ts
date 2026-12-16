import {
  RecordMarkEntriesInputSchema,
  ReceiveMarkLotInputSchema,
  type MarkEntryInput,
  type ReceiveMarkLotInput,
  type RecordMarkEntriesInput,
} from '@calibra-facil/schemas/marks'
import {
  MARK_TYPE_REGISTRY,
  markRangeCount,
  parseMarkNumber,
  parseMarkRange,
  type MarkRangeRefusal,
  type MarkTypeId,
} from '@calibra-facil/shared/country/marks'
import type {
  MarkEntryAction,
  MarkFoundCondition,
  MarkNumberMissingReason,
  SupplyModel,
} from '@calibra-facil/shared/marks'
import type { HeldMarkDto } from '@calibra-facil/contracts'
import { parseMoneyToCents } from '@calibra-facil/shared/money'

export type ReceiveFormValues = {
  authorizationId: number | null
  markType: MarkTypeId | null
  supplyModel: SupplyModel | null
  rememberSupplyModel: boolean
  firstNumber: string
  lastNumber: string
  quantity: string
  receivedOn: string
  feeSlipNumber: string
  feeAmount: string
  feePaidOn: string
  authorityRequestRef: string
  authorityRequestDate: string
  authorityRequestQuantity: string
  handoverMethod: '' | 'picked_up' | 'posted'
  handoverOn: string
  handoverBy: string
  handoverTrackingCode: string
  supplierName: string
  supplierTaxId: string
  invoiceNumber: string
  invoiceDate: string
  invoiceFiledWithAuthorityOn: string
  packLotCode: string
  validFrom: string
  validUntil: string
  notes: string
  distributeToUserId: string
  feeProofAttachmentId: number | null
  invoiceAttachmentId: number | null
  handoverReceiptAttachmentId: number | null
}

export type RangeFeedback =
  | { state: 'empty' }
  | { state: 'ok'; count: number; first: string; last: string }
  | {
      state: 'refused'
      reason: MarkRangeRefusal
      field: 'first' | 'last' | 'quantity'
      count: number | null
    }

function positiveInt(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value > 0 ? value : null
}

export function rangeFeedback(
  markType: MarkTypeId | null,
  first: string,
  last: string,
  quantity: string,
): RangeFeedback {
  if (!markType || first.trim() === '') return { state: 'empty' }
  const scheme = MARK_TYPE_REGISTRY[markType].numberScheme
  if (!scheme) return { state: 'empty' }
  const lastRaw = last.trim() === '' ? first : last
  const count = markRangeCount(scheme, first, lastRaw)
  const wanted = positiveInt(quantity) ?? count ?? 0
  const range = parseMarkRange(scheme, first, lastRaw, wanted)
  if (range.valid) {
    return {
      state: 'ok',
      count: range.quantity,
      first: range.first.display,
      last: range.last.display,
    }
  }
  return { state: 'refused', reason: range.reason, field: range.field, count }
}

function text(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function cents(raw: string): number | null {
  if (raw.trim() === '') return null
  const parsed = parseMoneyToCents(raw)
  return parsed.ok && parsed.cents >= 0 ? parsed.cents : null
}

export type ParsedForm<T> =
  | { ok: true; payload: T }
  | { ok: false; errors: Record<string, string> }

export function parseReceiveForm(
  values: ReceiveFormValues,
): ParsedForm<ReceiveMarkLotInput> {
  const info = values.markType ? MARK_TYPE_REGISTRY[values.markType] : null
  const serial = info?.tracking === 'serial'
  const feedback = rangeFeedback(
    values.markType,
    values.firstNumber,
    values.lastNumber,
    values.quantity,
  )
  if (serial && feedback.state === 'refused') {
    return {
      ok: false,
      errors: {
        [feedback.field === 'first'
          ? 'firstNumber'
          : feedback.field === 'last'
            ? 'lastNumber'
            : 'quantity']: feedback.reason,
      },
    }
  }
  const quantity =
    serial && feedback.state === 'ok'
      ? feedback.count
      : positiveInt(values.quantity)
  const parsed = ReceiveMarkLotInputSchema.safeParse({
    authorizationId: values.authorizationId,
    markType: values.markType,
    supplyModel: values.supplyModel,
    rememberSupplyModel: values.rememberSupplyModel,
    firstNumber: serial ? text(values.firstNumber) : null,
    lastNumber: serial
      ? (text(values.lastNumber) ?? text(values.firstNumber))
      : null,
    quantity,
    authorityRequestRef: text(values.authorityRequestRef),
    authorityRequestDate: text(values.authorityRequestDate),
    authorityRequestQuantity: positiveInt(values.authorityRequestQuantity),
    feeSlipNumber: text(values.feeSlipNumber),
    feeAmountCents: cents(values.feeAmount),
    feePaidOn: text(values.feePaidOn),
    feeProofAttachmentId: values.feeProofAttachmentId,
    handoverMethod: values.handoverMethod === '' ? null : values.handoverMethod,
    handoverOn: text(values.handoverOn),
    handoverBy: text(values.handoverBy),
    handoverTrackingCode: text(values.handoverTrackingCode),
    handoverReceiptAttachmentId: values.handoverReceiptAttachmentId,
    supplierName: text(values.supplierName),
    supplierTaxId: text(values.supplierTaxId),
    invoiceNumber: text(values.invoiceNumber),
    invoiceDate: text(values.invoiceDate),
    invoiceAttachmentId: values.invoiceAttachmentId,
    invoiceFiledWithAuthorityOn: text(values.invoiceFiledWithAuthorityOn),
    packLotCode: text(values.packLotCode),
    validFrom: text(values.validFrom),
    validUntil: text(values.validUntil),
    receivedOn: values.receivedOn,
    notes: text(values.notes),
    distributeToUserId: text(values.distributeToUserId),
  })
  if (!parsed.success) {
    return {
      ok: false,
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0] ?? 'form'),
          issue.message,
        ]),
      ),
    }
  }
  return { ok: true, payload: parsed.data }
}

export type NumberFeedback =
  | { state: 'empty' }
  | { state: 'ok'; display: string }
  | { state: 'refused'; reason: 'format' | 'check_digit' }
  | { state: 'free' }

export function numberFeedback(
  markType: MarkTypeId,
  raw: string,
): NumberFeedback {
  if (raw.trim() === '') return { state: 'empty' }
  const scheme = MARK_TYPE_REGISTRY[markType].numberScheme
  if (!scheme || scheme === 'GENERIC') return { state: 'free' }
  const parsed = parseMarkNumber(scheme, raw)
  if (parsed.valid) return { state: 'ok', display: parsed.display }
  return {
    state: 'refused',
    reason: parsed.reason === 'check_digit' ? 'check_digit' : 'format',
  }
}

export function lowestHeld(
  held: readonly HeldMarkDto[],
  markType: MarkTypeId,
): HeldMarkDto | null {
  const candidates = held.filter((mark) => mark.markType === markType)
  let lowest: HeldMarkDto | null = null
  for (const mark of candidates) {
    if (lowest === null || mark.number < lowest.number) lowest = mark
  }
  return lowest
}

export type SealingRow = {
  key: string
  sealingPointId: number | null
  sealingPointText: string
  removedType: MarkTypeId | ''
  removedNumber: string
  removedMissingReason: MarkNumberMissingReason | ''
  foundCondition: MarkFoundCondition | ''
  irregularitySuspected: boolean
  appliedType: MarkTypeId | ''
  appliedNumber: string
  pendingSupply: boolean
}

export type JobSectionValues = {
  repairType: MarkTypeId | ''
  repairNumber: string
  serviceNotPerformed: boolean
  noSealRemoved: boolean
  rows: SealingRow[]
}

function newClientEntryId(): string {
  return `web-${crypto.randomUUID()}`
}

export function buildJobEntriesPayload(
  job: { serviceOrderId: number | null; calibrationJobId: number | null },
  values: JobSectionValues,
  initial: {
    noSealRemovedDeclared: boolean
    servicePerformed: boolean
    allowedActions: readonly MarkEntryAction[]
  },
): ParsedForm<RecordMarkEntriesInput> {
  const canApply = initial.allowedActions.includes('applied')
  const refused: Record<string, string> = {}
  const check = (key: string, markType: MarkTypeId | '', raw: string) => {
    if (!markType) return
    const feedback = numberFeedback(markType, raw)
    if (feedback.state === 'refused') refused[key] = feedback.reason
  }
  check('repairNumber', values.repairType, values.repairNumber)
  values.rows.forEach((row) => {
    check(`${row.key}.removed`, row.removedType, row.removedNumber)
    if (!row.pendingSupply) {
      check(`${row.key}.applied`, row.appliedType, row.appliedNumber)
    }
  })
  if (Object.keys(refused).length > 0) return { ok: false, errors: refused }
  const entries: Array<Partial<MarkEntryInput>> = []
  if (canApply && values.repairType && values.repairNumber.trim()) {
    entries.push({
      clientEntryId: newClientEntryId(),
      action: 'applied',
      markType: values.repairType,
      numberText: values.repairNumber.trim(),
      controlStubOn: values.serviceNotPerformed
        ? 'instrument'
        : 'service_order',
    })
  }
  for (const row of values.rows) {
    const point = {
      sealingPointId: row.sealingPointId,
      sealingPointText: row.sealingPointText.trim() || null,
    }
    if (
      !values.noSealRemoved &&
      row.removedType &&
      (row.removedNumber.trim() || row.removedMissingReason)
    ) {
      entries.push({
        clientEntryId: newClientEntryId(),
        action: 'removed',
        markType: row.removedType,
        numberText: row.removedNumber.trim() || null,
        numberMissingReason: row.removedNumber.trim()
          ? null
          : row.removedMissingReason || null,
        foundCondition: row.foundCondition || null,
        irregularitySuspected: row.irregularitySuspected,
        ...point,
      })
    }
    if (
      canApply &&
      row.appliedType &&
      (row.appliedNumber.trim() || row.pendingSupply)
    ) {
      entries.push({
        clientEntryId: newClientEntryId(),
        action: 'applied',
        markType: row.appliedType,
        numberText: row.pendingSupply ? null : row.appliedNumber.trim(),
        pendingSupply: row.pendingSupply,
        ...point,
      })
    }
  }
  const parsed = RecordMarkEntriesInputSchema.safeParse({
    serviceOrderId: job.serviceOrderId,
    calibrationJobId: job.calibrationJobId,
    entries,
    noSealRemovedDeclared:
      values.noSealRemoved === initial.noSealRemovedDeclared
        ? null
        : values.noSealRemoved,
    serviceNotPerformed:
      values.serviceNotPerformed === !initial.servicePerformed
        ? null
        : values.serviceNotPerformed,
  })
  if (!parsed.success) {
    return {
      ok: false,
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          issue.path.join('.'),
          issue.message,
        ]),
      ),
    }
  }
  return { ok: true, payload: parsed.data }
}
