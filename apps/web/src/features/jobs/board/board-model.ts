import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import {
  JOB_TRANSITIONS,
  type JobCommand,
} from '@calibra-facil/schemas/job-transitions'
import type { JobStatus } from '@calibra-facil/schemas'

import { formatCalendarDate, formatLocale } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { PeekCan } from '@/components/list/peek-access'
import { jobDueSignal } from '@/features/jobs/due-signal'
import type { Job } from '@/features/jobs/types'

export const BOARD_COLUMN_IDS = [
  'draft',
  'in_progress',
  'review',
  'returned',
  'issuing',
  'approved',
] as const

export type BoardColumnId = (typeof BOARD_COLUMN_IDS)[number]

export type BoardColumn = {
  id: BoardColumnId
  label: string
  statuses: readonly JobStatus[]
}

export const BOARD_COLUMNS: readonly BoardColumn[] = [
  boardColumnOf('draft', msg`Rascunho`, ['DRAFT']),
  boardColumnOf('in_progress', msg`Em execução`, ['IN_PROGRESS']),
  boardColumnOf('review', msg`Em revisão`, ['REVIEW']),
  boardColumnOf('returned', msg`Devolvidas`, ['REJECTED']),
  boardColumnOf('issuing', msg`Emitindo`, ['RENDER_FAILED', 'GENERATING_PDF']),
  boardColumnOf('approved', msg`Aprovadas · 7 dias`, ['APPROVED']),
]

function boardColumnOf(
  id: BoardColumnId,
  label: MessageDescriptor,
  statuses: readonly JobStatus[],
): BoardColumn {
  return {
    id,
    get label() {
      return i18n._(label)
    },
    statuses,
  }
}

export const BOARD_STATUSES: readonly JobStatus[] = BOARD_COLUMNS.flatMap(
  (column) => column.statuses,
)

export const OPEN_BOARD_COLUMN_IDS: readonly BoardColumnId[] = [
  'draft',
  'in_progress',
  'review',
  'returned',
]

const OPEN_COLUMNS: ReadonlySet<BoardColumnId> = new Set(OPEN_BOARD_COLUMN_IDS)

export const OPEN_BOARD_STATUSES: readonly JobStatus[] = BOARD_COLUMNS.filter(
  (column) => OPEN_COLUMNS.has(column.id),
).flatMap((column) => column.statuses)

const APPROVED_WINDOW_DAYS = 7

export const BOARD_COLUMN_LIMIT = 50

export const BOARD_APPROVED_LIMIT = 100

export function boardStatusLimit(status: JobStatus): number {
  return status === 'APPROVED' ? BOARD_APPROVED_LIMIT : BOARD_COLUMN_LIMIT
}

export function approvedCountLabel(shown: number, truncated: boolean): string {
  return truncated ? `${shown}+` : String(shown)
}

function boardColumn(id: BoardColumnId): BoardColumn {
  const column = BOARD_COLUMNS.find((candidate) => candidate.id === id)
  if (!column) throw new Error(`Unknown board column: ${id}`)
  return column
}

export function boardColumnFor(
  status: JobStatus | string,
): BoardColumnId | null {
  const column = BOARD_COLUMNS.find((candidate) =>
    candidate.statuses.some((held) => held === status),
  )
  return column?.id ?? null
}

export function approvedRecently(
  job: Pick<Job, 'approvedAt'>,
  now: Date,
  days = APPROVED_WINDOW_DAYS,
): boolean {
  if (!job.approvedAt) return false
  const at = Date.parse(job.approvedAt)
  if (!Number.isFinite(at)) return false
  return now.getTime() - at <= days * 24 * 60 * 60 * 1000
}

function dueRank(job: Pick<Job, 'dueDate'>): number {
  if (!job.dueDate) return Number.POSITIVE_INFINITY
  const at = Date.parse(job.dueDate)
  return Number.isFinite(at) ? at : Number.POSITIVE_INFINITY
}

export function sortColumnJobs<T extends Job>(
  columnId: BoardColumnId,
  jobs: readonly T[],
): T[] {
  const order = boardColumn(columnId).statuses
  return (
    jobs
      .map((job, index) => ({ job, index }))
      // oxlint-disable-next-line unicorn/no-array-sort
      .sort((a, b) => {
        const status = order.indexOf(a.job.status) - order.indexOf(b.job.status)
        if (status !== 0) return status
        const late =
          Number(Boolean(b.job.isOverdue)) - Number(Boolean(a.job.isOverdue))
        if (late !== 0) return late
        const dueA = dueRank(a.job)
        const dueB = dueRank(b.job)
        if (dueA !== dueB) {
          if (!Number.isFinite(dueA)) return 1
          if (!Number.isFinite(dueB)) return -1
          return dueA - dueB
        }
        return a.index - b.index
      })
      .map((entry) => entry.job)
  )
}

export type BoardMove =
  | { kind: 'none' }
  | { kind: 'submit' }
  | { kind: 'refused'; message: string }

const COMMAND_LABEL: Partial<Record<JobCommand, MessageDescriptor>> = {
  execute: msg`Iniciar execução`,
  submit: msg`Enviar para revisão`,
  approve: msg`Aprovar e assinar`,
  reject: msg`Devolver com motivo`,
  retry_render: msg`Tentar emitir de novo`,
}

const SYSTEM_COMMAND_MESSAGE: Partial<Record<JobCommand, MessageDescriptor>> = {
  complete_render: msg`Esta mudança é feita pelo sistema quando o certificado termina de ser gerado.`,
  fail_render: msg`Esta mudança é feita pelo sistema quando a geração do certificado falha.`,
  revert_approval: msg`Esta mudança é feita só pelo sistema, quando a emissão não consegue começar logo depois da aprovação.`,
}

const BOARD_SUBMIT_FROM: readonly JobStatus[] = ['DRAFT', 'IN_PROGRESS']

export const SUBMIT_PERMISSION_REFUSED =
  // oxlint-disable-next-line calibra/no-unlocalized-strings
  'Seu papel não permite enviar calibrações para revisão.'

function submitPermissionRefused() {
  return t`Seu papel não permite enviar calibrações para revisão.`
}

function edgeCommand(from: JobStatus, to: BoardColumn): JobCommand | null {
  for (const transition of JOB_TRANSITIONS) {
    if (transition.from !== from) continue
    if (transition.to === from) continue
    if (to.statuses.some((status) => status === transition.to)) {
      return transition.command
    }
  }
  return null
}

function requiresCommandMessage(command: JobCommand, from: JobStatus): string {
  const descriptor = COMMAND_LABEL[command]
  const label =
    command === 'submit' && from === 'REJECTED'
      ? t`Reenviar para revisão`
      : descriptor
        ? i18n._(descriptor)
        : command
  return t`Esta mudança exige ${label} na página da calibração.`
}

export function boardMove({
  from,
  to,
  can,
  submitAvailable,
  submitUnavailableReason,
}: {
  from: JobStatus
  to: BoardColumnId
  can: PeekCan
  submitAvailable: boolean
  submitUnavailableReason?: string | null
}): BoardMove {
  if (boardColumnFor(from) === to) return { kind: 'none' }
  const target = boardColumn(to)
  const command = edgeCommand(from, target)

  if (
    command === 'submit' &&
    BOARD_SUBMIT_FROM.some((status) => status === from)
  ) {
    if (!can({ calibration: ['submit'] })) {
      return { kind: 'refused', message: submitPermissionRefused() }
    }
    if (!submitAvailable) {
      return {
        kind: 'refused',
        message:
          submitUnavailableReason ??
          t`O envio para revisão não está disponível agora.`,
      }
    }
    return { kind: 'submit' }
  }
  const systemMessage = command ? SYSTEM_COMMAND_MESSAGE[command] : undefined
  if (systemMessage) {
    return { kind: 'refused', message: i18n._(systemMessage) }
  }
  if (command) {
    return { kind: 'refused', message: requiresCommandMessage(command, from) }
  }
  return {
    kind: 'refused',
    message: t`Esta mudança não existe no fluxo da calibração.`,
  }
}

export function acceptsDrop(move: BoardMove): boolean {
  return move.kind === 'submit'
}

export type CardCommand =
  | { kind: 'execute'; label: string }
  | { kind: 'record'; label: string }
  | { kind: 'retry_render'; label: string }

export function cardCommand(
  job: Pick<Job, 'status' | 'technicianId'>,
  {
    can,
    userId,
    reviewAvailable,
    retryAvailable,
  }: {
    can: PeekCan
    userId: string | null | undefined
    reviewAvailable: boolean
    retryAvailable: boolean
  },
): CardCommand | null {
  const canExecute = can({ calibration: ['execute'] })
  const canApprove = can({ calibration: ['approve'] })
  switch (job.status) {
    case 'DRAFT':
      return canExecute ? { kind: 'execute', label: t`Iniciar` } : null
    case 'IN_PROGRESS':
      return canExecute ? { kind: 'execute', label: t`Continuar` } : null
    case 'REJECTED':
      return canExecute ? { kind: 'execute', label: t`Corrigir` } : null
    case 'REVIEW':
      return canApprove &&
        reviewAvailable &&
        (!userId || job.technicianId !== userId)
        ? { kind: 'record', label: t`Revisar` }
        : null
    case 'RENDER_FAILED':
      return canApprove && retryAvailable
        ? { kind: 'retry_render', label: t`Tentar emitir de novo` }
        : null
    default:
      return null
  }
}

export function stageAge(
  since: string | null | undefined,
  now: Date,
): string | null {
  if (!since) return null
  const at = Date.parse(since)
  if (!Number.isFinite(at)) return null
  const minutes = Math.max(0, Math.floor((now.getTime() - at) / 60_000))
  if (minutes < 1) return t`agora`
  if (minutes < 60) return t`há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t`há ${hours} h`
  const days = Math.floor(hours / 24)
  return t`há ${days} d`
}

export function boardDueLabel(
  job: Pick<Job, 'status' | 'dueDate' | 'isOverdue' | 'daysUntilDue'>,
): { label: string; tone: SignalTone; title: string } | null {
  const signal = jobDueSignal(job)
  const date = job.dueDate ? formatCalendarDate(job.dueDate, 'date') : null
  if (!signal) {
    return date
      ? { label: date, tone: 'neutral', title: t`Prazo ${date}` }
      : null
  }
  const remaining = job.daysUntilDue
  const label = job.isOverdue
    ? remaining != null && remaining < 0
      ? lateDaysLabel(-remaining)
      : t`Atrasada`
    : remaining === 0
      ? t`Vence hoje`
      : plural(
          { remaining: remaining ?? 0 },
          { 0: 'Faltam 0 d', one: 'Falta # d', other: 'Faltam # d' },
        )
  const signalLabel = signal.label
  return {
    label,
    tone: signal.tone,
    title: date ? t`${signalLabel} · prazo ${date}` : signalLabel,
  }
}

function lateDaysLabel(days: number) {
  return t`${days} d atraso`
}

export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase()
}

export type TechnicianLane = {
  id: string | null
  name: string
  jobs: Job[]
  open: number
}

export function technicianLanes(jobs: readonly Job[]): TechnicianLane[] {
  const lanes = new Map<string, TechnicianLane>()
  for (const job of jobs) {
    const key = job.technicianId ?? ''
    let lane = lanes.get(key)
    if (!lane) {
      lane = {
        id: job.technicianId,
        name: job.technicianId
          ? job.technicianName || t`Técnico sem nome`
          : t`Sem técnico`,
        jobs: [],
        open: 0,
      }
      lanes.set(key, lane)
    }
    lane.jobs.push(job)
    const column = boardColumnFor(job.status)
    if (column && OPEN_COLUMNS.has(column)) lane.open += 1
  }
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...lanes.values()].sort((a, b) => {
    if (a.id === null) return 1
    if (b.id === null) return -1
    return a.name.localeCompare(b.name, formatLocale())
  })
}

const EDGE_SCROLL_ZONE = 72
const EDGE_SCROLL_MAX_STEP = 28

export function edgeScrollStep(
  clientX: number,
  box: { left: number; right: number },
): number {
  const fromLeft = clientX - box.left
  const fromRight = box.right - clientX
  if (fromLeft < EDGE_SCROLL_ZONE) {
    const depth = 1 - Math.max(0, fromLeft) / EDGE_SCROLL_ZONE
    return -Math.ceil(depth * EDGE_SCROLL_MAX_STEP)
  }
  if (fromRight < EDGE_SCROLL_ZONE) {
    const depth = 1 - Math.max(0, fromRight) / EDGE_SCROLL_ZONE
    return Math.ceil(depth * EDGE_SCROLL_MAX_STEP)
  }
  return 0
}
