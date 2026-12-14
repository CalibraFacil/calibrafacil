import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'

import { formatInstant } from '@calibra-facil/shared/format'

import {
  CORRECTIVE_ACTION_STATUS,
  NON_CONFORMANCE_STATUS,
} from '@calibra-facil/schemas/machines'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export const NC_TYPE_LABELS: Record<string, MessageDescriptor> = {
  work: msg`Trabalho`,
  equipment: msg`Instrumento`,
  documentation: msg`Documentação`,
  out_of_tolerance: msg`Fora de tolerância`,
}

export const NC_DISPOSITION_LABELS: Record<string, MessageDescriptor> = {
  rework: msg`Retrabalho`,
  scrap: msg`Sucata`,
  use_as_is: msg`Uso como está`,
  concession: msg`Concessão`,
}

export const CAPA_SEVERITY_LABELS: Record<string, MessageDescriptor> = {
  minor: msg`Menor`,
  major: msg`Maior`,
  critical: msg`Crítica`,
}

export const CAPA_SEVERITY_TONES: Record<string, SignalTone> = {
  minor: 'neutral',
  major: 'warning',
  critical: 'critical',
}

export const CAPA_CATEGORY_LABELS: Record<string, MessageDescriptor> = {
  method: msg`Método`,
  equipment: msg`Instrumento`,
  personnel: msg`Pessoal`,
  procedure: msg`Procedimento`,
  environment: msg`Ambiente`,
  other: msg`Outro`,
}

export const CAPA_SOURCE_LABELS: Record<string, MessageDescriptor> = {
  internal_audit: msg`Auditoria interna`,
  customer_complaint: msg`Reclamação de cliente`,
  nc_detection: msg`Detecção de NC`,
  external_audit: msg`Auditoria externa`,
  management_review: msg`Revisão gerencial`,
}

export const CAPA_TYPE_LABELS: Record<string, MessageDescriptor> = {
  corrective: msg`Corretiva`,
  preventive: msg`Preventiva`,
}

export const RCA_METHOD_LABELS: Record<string, MessageDescriptor> = {
  '5_whys': msg`5 porquês`,
  fishbone: msg`Diagrama de Ishikawa`,
  pareto: msg`Análise de Pareto`,
  other: msg`Outro`,
}

export function labelOf(
  map: Record<string, MessageDescriptor>,
  value: string | null,
) {
  if (!value) return null
  const descriptor = map[value]
  return descriptor ? i18n._(descriptor) : value
}

export function formatAgeDays(days: number) {
  return plural(days, { 0: '# dias', one: '# dia', other: '# dias' })
}

export function formatCapaAge(capa: {
  status: string
  closedAt: string | null
  ageDays: number
}) {
  if (capa.status === 'CLOSED' && capa.closedAt) {
    const closedOn = formatInstant(capa.closedAt, 'date')
    return t`Fechada em ${closedOn}`
  }
  return formatAgeDays(capa.ageDays)
}

export const MIN_RECORD_TEXT = 10

export function minTextDescription(
  text: string,
  base: string,
  min = MIN_RECORD_TEXT,
) {
  const missing = min - text.trim().length
  if (missing <= 0) return base
  if (missing >= min) return t`${base} Escreva ao menos ${min} caracteres.`
  return plural(missing, {
    0: `${base} Escreva ao menos ${min} caracteres (faltam 0).`,
    one: `${base} Escreva ao menos ${min} caracteres (falta #).`,
    other: `${base} Escreva ao menos ${min} caracteres (faltam #).`,
  })
}

export const NC_AGEING_DAYS = 30

export function ncStatusTone(nc: {
  status: string
  ageDays?: number
}): SignalTone {
  const status = NON_CONFORMANCE_STATUS.parse(nc.status)
  if (status === 'open') {
    return nc.ageDays !== undefined && nc.ageDays > NC_AGEING_DAYS
      ? 'critical'
      : 'warning'
  }
  if (status === 'under_review') return 'info'
  return status ? NON_CONFORMANCE_STATUS.tone(status) : 'neutral'
}

export function capaStatusTone(status: string, overdue = false): SignalTone {
  if (overdue) return 'critical'
  const known = CORRECTIVE_ACTION_STATUS.parse(status)
  if (!known) return 'neutral'
  return known === 'OPEN' ? 'warning' : CORRECTIVE_ACTION_STATUS.tone(known)
}
