import type {
  AssignableTrainingRecord,
  CompetenceStatus,
  TrainingType,
} from './types'
import { COMPETENCE_MACHINE } from '@calibra-facil/schemas/machines'
import { dateOnlyDaysBetween } from '@calibra-facil/shared/calendar-date'
import { formatInstant } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export const COMPETENCE_WORKFLOW_STEPS: CompetenceStatus[] = [
  'REQUESTED',
  'TRAINING_ASSIGNED',
  'IN_TRAINING',
  'PENDING_EVALUATION',
  'ACTIVE',
]

export const TRAINING_TYPE_LABELS: Record<TrainingType, string> = {
  internal: 'Interno',
  external: 'Externo',
  ojt: 'Em serviço',
  proficiency_test: 'Teste de proficiência',
}

const TRAINING_TYPE_SET = new Set<string>(Object.keys(TRAINING_TYPE_LABELS))

export type CompetenceEvaluationPayload = {
  passed: boolean
  notes?: string
  qualifiedAt?: string
  expiresAt?: string
}

export type CreateTrainingRecordDraft = {
  userId: string
  title: string
  type: TrainingType
  provider: string
  description: string
  startDate: string
  endDate: string
}

export function formatCompetenceDate(dateString: string | null | undefined) {
  return formatInstant(dateString, 'date', { empty: '-' })
}

export function getTodayDateInputValue(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// A date field ("2026-05-20") names a day on the user's own calendar, and the
// screens read dates back in the browser's zone: so it is local midnight.
// `new Date("2026-05-20")` would be UTC midnight, the evening before in Brazil.
function toISOStringFromDateInput(value: string) {
  return new Date(`${value}T00:00:00`).toISOString()
}

export function isTrainingType(value: string): value is TrainingType {
  return TRAINING_TYPE_SET.has(value)
}

export function isTerminalInactiveStatus(status: CompetenceStatus) {
  return (
    status === 'SUSPENDED' || status === 'EXPIRED' || status === 'CANCELLED'
  )
}

export function canCancelCompetenceStatus(status: CompetenceStatus) {
  return COMPETENCE_MACHINE.canTransition(status, 'cancel')
}

export function canRenewCompetenceStatus(status: CompetenceStatus) {
  return COMPETENCE_MACHINE.canTransition(status, 'renew')
}

export function getCompetenceWorkflowStepIndex(status: CompetenceStatus) {
  return COMPETENCE_WORKFLOW_STEPS.indexOf(status)
}

export function isWorkflowStepCompleted(
  currentStatus: CompetenceStatus,
  stepIndex: number,
) {
  return getCompetenceWorkflowStepIndex(currentStatus) > stepIndex
}

export function isWorkflowStepCurrent(
  currentStatus: CompetenceStatus,
  step: CompetenceStatus,
) {
  return currentStatus === step
}

export function filterAssignableTrainingRecords(
  records: AssignableTrainingRecord[],
  competenceId: string,
) {
  const numericCompetenceId = Number(competenceId)
  return records.filter(
    (record) =>
      record.competenceId === null ||
      record.competenceId === numericCompetenceId,
  )
}

export function toggleTrainingSelection(
  current: number[],
  trainingId: number,
  checked: boolean,
) {
  if (checked) {
    return current.includes(trainingId) ? current : [...current, trainingId]
  }
  return current.filter((id) => id !== trainingId)
}

export function createTrainingRecordPayload(draft: CreateTrainingRecordDraft) {
  return {
    userId: draft.userId,
    title: draft.title.trim(),
    type: draft.type,
    provider: draft.provider.trim() || undefined,
    description: draft.description.trim() || undefined,
    startDate: toISOStringFromDateInput(draft.startDate),
    endDate: draft.endDate
      ? toISOStringFromDateInput(draft.endDate)
      : undefined,
  }
}

export function createCompetenceEvaluationPayload({
  passed,
  notes,
  expiresAt,
  now = new Date(),
}: {
  passed: boolean
  notes: string
  expiresAt: string
  now?: Date
}): CompetenceEvaluationPayload {
  return {
    passed,
    notes: notes || undefined,
    qualifiedAt: passed ? now.toISOString() : undefined,
    expiresAt:
      passed && expiresAt ? toISOStringFromDateInput(expiresAt) : undefined,
  }
}

/** The dashboard's "competências a vencer" window: active ones expiring within it. */
export const COMPETENCE_EXPIRY_WARNING_DAYS = 30

export type CompetenceExpiry = {
  tone: SignalTone
  /** "Expira em 12 dias", "Vencida há 3 dias"; absent when there is nothing to say. */
  label: string
  days: number
}

/**
 * Where an active competence stands against its expiry date: expired but not
 * yet swept (critical), expiring within the dashboard window (warning), or
 * comfortably valid (neutral). Only an active competence has a deadline to
 * watch: every other status, and an active one without an expiry, has none.
 */
function plural(n: number) {
  return `${n} ${n === 1 ? 'dia' : 'dias'}`
}

export function competenceExpiry(
  status: CompetenceStatus,
  expiresAt: string | null | undefined,
  today = new Date(),
): CompetenceExpiry | null {
  if (status !== 'ACTIVE' || !expiresAt) return null
  // An expiry is a date field: it names its own day.
  const days = dateOnlyDaysBetween(today, new Date(expiresAt))
  if (days < 0) {
    return { tone: 'critical', days, label: `Vencida há ${plural(-days)}` }
  }
  if (days === 0) return { tone: 'warning', days, label: 'Expira hoje' }
  if (days <= COMPETENCE_EXPIRY_WARNING_DAYS) {
    return { tone: 'warning', days, label: `Expira em ${plural(days)}` }
  }
  return { tone: 'neutral', days, label: `Expira em ${plural(days)}` }
}
