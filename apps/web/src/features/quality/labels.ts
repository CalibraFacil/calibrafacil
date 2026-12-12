import { formatInstant } from '@calibra-facil/shared/format'

import {
  CORRECTIVE_ACTION_STATUS,
  NON_CONFORMANCE_STATUS,
} from '@calibra-facil/schemas/machines'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

/**
 * pt-BR labels (and tones) of the quality records' classifications: NC type and
 * disposition, CAPA severity, category, source and root-cause method. The wire
 * carries most of them as plain strings, so every lookup falls back to the raw
 * value instead of hiding it.
 */

export const NC_TYPE_LABELS: Record<string, string> = {
  work: 'Trabalho',
  equipment: 'Instrumento',
  documentation: 'Documentação',
  out_of_tolerance: 'Fora de tolerância',
}

export const NC_DISPOSITION_LABELS: Record<string, string> = {
  rework: 'Retrabalho',
  scrap: 'Sucata',
  use_as_is: 'Uso como está',
  concession: 'Concessão',
}

export const CAPA_SEVERITY_LABELS: Record<string, string> = {
  minor: 'Menor',
  major: 'Maior',
  critical: 'Crítica',
}

export const CAPA_SEVERITY_TONES: Record<string, SignalTone> = {
  minor: 'neutral',
  major: 'warning',
  critical: 'critical',
}

export const CAPA_CATEGORY_LABELS: Record<string, string> = {
  method: 'Método',
  equipment: 'Instrumento',
  personnel: 'Pessoal',
  procedure: 'Procedimento',
  environment: 'Ambiente',
  other: 'Outro',
}

export const CAPA_SOURCE_LABELS: Record<string, string> = {
  internal_audit: 'Auditoria interna',
  customer_complaint: 'Reclamação de cliente',
  nc_detection: 'Detecção de NC',
  external_audit: 'Auditoria externa',
  management_review: 'Revisão gerencial',
}

export const CAPA_TYPE_LABELS: Record<string, string> = {
  corrective: 'Corretiva',
  preventive: 'Preventiva',
}

export const RCA_METHOD_LABELS: Record<string, string> = {
  '5_whys': '5 porquês',
  fishbone: 'Diagrama de Ishikawa',
  pareto: 'Análise de Pareto',
  other: 'Outro',
}

export function labelOf(map: Record<string, string>, value: string | null) {
  if (!value) return null
  return map[value] ?? value
}

/** "1 dia" / "12 dias": the age of a record in days. */
export function formatAgeDays(days: number) {
  return `${days} ${days === 1 ? 'dia' : 'dias'}`
}

/**
 * How long a CAPA has been open, or when it was closed: a closed CAPA stops
 * ageing, so its age would keep growing for a record that no longer changes.
 */
export function formatCapaAge(capa: {
  status: string
  closedAt: string | null
  ageDays: number
}) {
  return capa.status === 'CLOSED' && capa.closedAt
    ? `Fechada em ${formatInstant(capa.closedAt, 'date')}`
    : formatAgeDays(capa.ageDays)
}

/** The least a justification or an evidence text may have (the API's rule). */
export const MIN_RECORD_TEXT = 10

/**
 * The description of a field whose submit waits for `min` characters: says what
 * is missing while the text is short, so a disabled button is never a mystery.
 */
export function minTextDescription(
  text: string,
  base: string,
  min = MIN_RECORD_TEXT,
) {
  const missing = min - text.trim().length
  if (missing <= 0) return base
  return `${base} Escreva ao menos ${min} caracteres${missing < min ? ` (${missing === 1 ? 'falta 1' : `faltam ${missing}`})` : ''}.`
}

/**
 * An NC still without a disposition for longer than this (days since it was
 * detected) reads as ageing (§8.7 follow-up). It is the API's own definition of
 * `ageBrackets.moreThan30Days`, so the header count and the flagged rows agree.
 */
export const NC_AGEING_DAYS = 30

/**
 * The tone of an NC's status. Red is kept for the late: an NC waiting for its
 * disposition is a warning, critical only once it is ageing (past
 * `NC_AGEING_DAYS`, when the age is known); one under analysis is information.
 */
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

/**
 * The tone of a CAPA's status. An open CAPA waits for its investigation: a
 * warning, not an alarm. Red is for the late (`overdue`).
 */
export function capaStatusTone(status: string, overdue = false): SignalTone {
  if (overdue) return 'critical'
  const known = CORRECTIVE_ACTION_STATUS.parse(status)
  if (!known) return 'neutral'
  return known === 'OPEN' ? 'warning' : CORRECTIVE_ACTION_STATUS.tone(known)
}
