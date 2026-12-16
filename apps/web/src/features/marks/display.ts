import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { calendarDateFromKey } from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate, formatMoney } from '@calibra-facil/shared/format'
import {
  MARK_TYPE_REGISTRY,
  marksForAuthorizationKind,
  type MarkRangeRefusal,
  type MarkTypeId,
} from '@calibra-facil/shared/country/marks'
import type { LegalMetrologyAuthorizationKind } from '@calibra-facil/shared/country/types'
import {
  type MarkDeliveryWarning,
  type MarkFoundCondition,
  type MarkNoticeKind,
  type MarkNumberMissingReason,
  type MarkSpoilReason,
  type SupplyModel,
} from '@calibra-facil/shared/marks'
import {
  MARK_FOUND_CONDITION_LABELS,
  MARK_NOTICE_KIND_LABELS,
  MARK_NUMBER_MISSING_REASON_LABELS,
  MARK_SPOIL_REASON_LABELS,
  SUPPLY_MODEL_LABELS,
} from '@calibra-facil/shared/mark-labels'

function hasKey<T extends object>(
  record: T,
  key: string,
): key is Extract<keyof T, string> {
  return Object.hasOwn(record, key)
}

export function markTypeLabel(markType: MarkTypeId): string {
  return translateUiText(MARK_TYPE_REGISTRY[markType].label)
}

export function supplyModelLabel(model: SupplyModel): string {
  return translateUiText(SUPPLY_MODEL_LABELS[model])
}

export function foundConditionLabel(condition: MarkFoundCondition): string {
  return translateUiText(MARK_FOUND_CONDITION_LABELS[condition])
}

export function missingReasonLabel(reason: MarkNumberMissingReason): string {
  return translateUiText(MARK_NUMBER_MISSING_REASON_LABELS[reason])
}

export function spoilReasonLabel(reason: MarkSpoilReason): string {
  return translateUiText(MARK_SPOIL_REASON_LABELS[reason])
}

export function noticeKindLabel(kind: MarkNoticeKind): string {
  return translateUiText(MARK_NOTICE_KIND_LABELS[kind])
}

export function marksPageName(kind: LegalMetrologyAuthorizationKind | null) {
  return kind
    ? translateUiText(marksForAuthorizationKind(kind).pageName)
    : i18n._(msg`Marcas de reparo e de selagem`)
}

const REFUSALS = {
  empty: msg`Informe o número`,
  format: msg`Número em formato não reconhecido`,
  check_digit: msg`O dígito verificador não confere com o número`,
  range_quantity_mismatch: msg`A faixa não tem a quantidade informada`,
  range_order: msg`O último número vem antes do primeiro`,
  range_prefix: msg`O primeiro e o último número são de séries diferentes`,
  range_too_large: msg`Uma faixa tem no máximo 5.000 números`,
} as const satisfies Record<MarkRangeRefusal, unknown>

export function refusalLabel(reason: string): string {
  return hasKey(REFUSALS, reason)
    ? i18n._(REFUSALS[reason])
    : translateUiText(reason)
}

const WARNINGS = {
  repair_mark_missing: msg`a marca de reparo aposta`,
  removed_marks_undeclared: msg`as marcas de selagem retiradas, ou a declaração de que nenhuma foi retirada`,
} as const satisfies Record<MarkDeliveryWarning, unknown>

export function deliveryWarningLabel(warning: MarkDeliveryWarning): string {
  return i18n._(WARNINGS[warning])
}

const FIELDS = {
  owner: msg`Proprietário`,
  owner_id: msg`CNPJ ou CPF`,
  address: msg`Endereço`,
  service_date: msg`Data do serviço`,
  make: msg`Marca do instrumento`,
  model: msg`Modelo`,
  serial_number: msg`Número de série`,
  authority_instrument_number: msg`Número do instrumento no órgão`,
  max_capacity: msg`Capacidade máxima`,
  repair_mark: msg`Marca de reparo`,
  technician: msg`Técnico`,
  service_order: msg`Ordem de serviço`,
  service_description: msg`Descrição do serviço`,
} as const

export function accountabilityFieldLabel(key: string): string {
  return hasKey(FIELDS, key) ? i18n._(FIELDS[key]) : key
}

const AUTHORITY_WORDS = {
  applied: msg`Afixado`,
  removed: msg`Rompido`,
} as const

export function authorityActionWord(action: 'applied' | 'removed'): string {
  return i18n._(AUTHORITY_WORDS[action])
}

const EVENTS = {
  receive: msg`Recebida`,
  distribute: msg`Distribuída`,
  collect: msg`Recolhida`,
  apply: msg`Aposta`,
  revert_application: msg`Aposição desfeita`,
  remove: msg`Retirada`,
  find_broken: msg`Encontrada rompida`,
  spoil: msg`Inutilizada`,
  lose: msg`Extravio registrado`,
  report_stolen: msg`Roubo registrado`,
  return_to_authority: msg`Devolvida ao órgão`,
  cancel: msg`Cancelada`,
  reinstate: msg`Reativada`,
  open: msg`Aberta`,
  mark_reported: msg`Lançada`,
  waive: msg`Dispensada`,
  reopen: msg`Reaberta`,
  mark_communicated: msg`Comunicada ao órgão`,
  dismiss: msg`Descartada`,
  note_authority_unavailable: msg`Sistema do órgão fora do ar`,
} as const

export function markEventLabel(command: string): string {
  return hasKey(EVENTS, command) ? i18n._(EVENTS[command]) : command
}

export function formatDay(key: string): string {
  const day = calendarDateFromKey(key)
  return day ? formatCalendarDate(day) : key
}

export function formatCents(cents: number): string {
  return formatMoney(cents)
}

export function authorityNoticeText(input: {
  job: string
  asset: string
  number: string
  condition: string
  photoCount: number
}): string {
  const { job, asset, number, condition, photoCount } = input
  const base = t`Comunicamos que, no serviço ${job} (${asset}), a marca ${number} foi encontrada no estado: ${condition}.`
  if (photoCount === 0) return base
  const photos = plural(photoCount, {
    0: 'Nenhuma foto anexa.',
    one: 'A foto segue anexa.',
    other: 'As # fotos seguem anexas.',
  })
  return `${base} ${photos}`
}

export function markSpanLabel(
  span: { first: string; last: string; count: number } | null,
): string | null {
  if (span === null) return null
  if (span.count === 1) return span.first
  const { first, last, count } = span
  return t`${first} a ${last} (${count})`
}
