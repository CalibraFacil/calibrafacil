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

/**
 * The calibration pipeline board (spec §3.2) as data: its columns are the job
 * machine's states in flow order, a drop is legal only along an edge of the
 * machine (`job-transitions.ts`) that this user may take from the board, and
 * every card offers at most one button, the legal next command.
 *
 * Pure: no React, no router, no transport, so the legal-edge matrix is tested
 * per role without rendering.
 */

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
  /** The statuses the column holds; the first ones sort to the top. */
  statuses: readonly JobStatus[]
}

/**
 * Flow order. "Emitindo" holds both the render in flight and the failed one
 * (failures pinned on top); "Aprovadas" shows only the last 7 days and starts
 * collapsed. CANCELED and SUPERSEDED have no column: they live in the list.
 */
export const BOARD_COLUMNS: readonly BoardColumn[] = [
  boardColumnOf('draft', msg`Rascunho`, ['DRAFT']),
  boardColumnOf('in_progress', msg`Em execução`, ['IN_PROGRESS']),
  boardColumnOf('review', msg`Em revisão`, ['REVIEW']),
  boardColumnOf('returned', msg`Devolvidas`, ['REJECTED']),
  boardColumnOf('issuing', msg`Emitindo`, ['RENDER_FAILED', 'GENERATING_PDF']),
  boardColumnOf('approved', msg`Aprovadas · 7 dias`, ['APPROVED']),
]

/** A column whose label is read in the active language each time. */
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

/** Every status the board reads, one `jobs.list` call each. */
export const BOARD_STATUSES: readonly JobStatus[] = BOARD_COLUMNS.flatMap(
  (column) => column.statuses,
)

/**
 * The columns that count as open work: the board's "N em aberto", the
 * capacity strip and the home's "Em aberto" basis all count these.
 */
export const OPEN_BOARD_COLUMN_IDS: readonly BoardColumnId[] = [
  'draft',
  'in_progress',
  'review',
  'returned',
]

const OPEN_COLUMNS: ReadonlySet<BoardColumnId> = new Set(OPEN_BOARD_COLUMN_IDS)

/** The statuses of the open columns, in flow order. */
export const OPEN_BOARD_STATUSES: readonly JobStatus[] = BOARD_COLUMNS.filter(
  (column) => OPEN_COLUMNS.has(column.id),
).flatMap((column) => column.statuses)

/** How many days back the "Aprovadas" column reaches. */
const APPROVED_WINDOW_DAYS = 7

/** Cards a column reads at most (`limit` of its `jobs.list` call). */
export const BOARD_COLUMN_LIMIT = 50

/**
 * The approved read is larger (the list's maximum): `jobs.list` has no
 * approved-since filter and orders by creation, so the 7-day window is cut
 * from the most recently created approvals. [API] an `approvedFrom` filter
 * would make the column exact.
 */
export const BOARD_APPROVED_LIMIT = 100

/** The `limit` of a status's `jobs.list` call. */
export function boardStatusLimit(status: JobStatus): number {
  return status === 'APPROVED' ? BOARD_APPROVED_LIMIT : BOARD_COLUMN_LIMIT
}

/**
 * The "Aprovadas · 7 dias" count: exact only when the approved read held
 * every approved job. When it did not, approvals of older-created jobs may be
 * missing, so the number reads "N+" instead of claiming to be the total.
 */
export function approvedCountLabel(shown: number, truncated: boolean): string {
  return truncated ? `${shown}+` : String(shown)
}

function boardColumn(id: BoardColumnId): BoardColumn {
  const column = BOARD_COLUMNS.find((candidate) => candidate.id === id)
  if (!column) throw new Error(`Unknown board column: ${id}`)
  return column
}

/** The column a status sits in, or null (cancelled, superseded). */
export function boardColumnFor(
  status: JobStatus | string,
): BoardColumnId | null {
  const column = BOARD_COLUMNS.find((candidate) =>
    candidate.statuses.some((held) => held === status),
  )
  return column?.id ?? null
}

/** An approval inside the column's window (`approvedAt` within the last 7 days). */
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

/**
 * A column's cards: the statuses in the column's order (a failed render above
 * the renders in flight), then late work first, then the nearest due date;
 * jobs without one go last. Stable for equal keys.
 */
export function sortColumnJobs<T extends Job>(
  columnId: BoardColumnId,
  jobs: readonly T[],
): T[] {
  const order = boardColumn(columnId).statuses
  return (
    jobs
      .map((job, index) => ({ job, index }))
      // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; no toSorted in the ES2022 lib target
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

// — Moves —

/** What the board does with a card dropped (or moved by the menu) on a column. */
export type BoardMove =
  /** Same column: nothing happens. */
  | { kind: 'none' }
  /** The `submit` edge: open the submit check (the bench's gating). */
  | { kind: 'submit' }
  /** Not from the board: say which command, where; the card snaps back. */
  | { kind: 'refused'; message: string }

/** How the commands are called on the calibration page (the buttons' words). */
const COMMAND_LABEL: Partial<Record<JobCommand, MessageDescriptor>> = {
  execute: msg`Iniciar execução`,
  submit: msg`Enviar para revisão`,
  approve: msg`Aprovar e assinar`,
  reject: msg`Devolver com motivo`,
  retry_render: msg`Tentar emitir de novo`,
}

/**
 * Commands only the system runs (the render worker, a failed dispatch), each
 * with the moment it runs.
 */
const SYSTEM_COMMAND_MESSAGE: Partial<Record<JobCommand, MessageDescriptor>> = {
  complete_render: msg`Esta mudança é feita pelo sistema quando o certificado termina de ser gerado.`,
  fail_render: msg`Esta mudança é feita pelo sistema quando a geração do certificado falha.`,
  revert_approval: msg`Esta mudança é feita só pelo sistema, quando a emissão não consegue começar logo depois da aprovação.`,
}

/** The statuses the board may submit from (spec §3.2: DRAFT/IN_PROGRESS). */
const BOARD_SUBMIT_FROM: readonly JobStatus[] = ['DRAFT', 'IN_PROGRESS']

/** The refusal's pt-BR source text (tests compare the message against it). */
export const SUBMIT_PERMISSION_REFUSED =
  // oxlint-disable-next-line calibra/no-unlocalized-strings -- the pt-BR source of submitPermissionRefused(), kept for tests
  'Seu papel não permite enviar calibrações para revisão.'

function submitPermissionRefused() {
  return t`Seu papel não permite enviar calibrações para revisão.`
}

/** The machine command that takes `from` into one of `to`'s statuses, if any. */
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

/**
 * The move of a `from` card onto column `to`, for this user. Only
 * DRAFT/IN_PROGRESS → "Em revisão" runs from the board, as `submit`, and only
 * for a role holding `calibration.submit` while the command can run here
 * (`submitAvailable`, from `useOperationAvailability`). Every other edge of
 * the machine names its command and stays on the calibration page; approve
 * and reject never run from a drop (spec §3.2, §7.2). A move the machine has
 * no edge for says so.
 */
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
  /** Why `submit` cannot run here right now (offline, sync pending). */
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

/** Whether `to` accepts a drop of `from` (what a column shows while dragging). */
export function acceptsDrop(move: BoardMove): boolean {
  return move.kind === 'submit'
}

// — The card's one button —

export type CardCommand =
  | { kind: 'execute'; label: string }
  | { kind: 'record'; label: string }
  | { kind: 'retry_render'; label: string }

/**
 * The legal next command of a card for this user, or null. Execution links to
 * the bench (`calibration.execute`); the render retry runs from the card for
 * an approver. A cloud-only command (review, retry) is hidden while it cannot
 * run here.
 *
 * "Revisar" only opens the calibration page; it decides nothing. The server
 * owns separation of duties: the page asks it (`allowedActions`) whether this
 * user may approve. The list row carries the assigned technician, not the
 * submitter, so the board can only guess, and guesses conservatively: it
 * hides "Revisar" from the assigned technician. If the server's rule changes,
 * the page follows it; this hint may then hide the button from someone the
 * server would allow, never the reverse.
 */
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

// — Facts on a card —

/** The time a card has been still, as "há 3 h" / "há 2 d" ("agora" under a minute). */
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

/**
 * A card's due date, short enough to sit beside the job code: "3 d atraso",
 * "Vence hoje", "Faltam 3 d", else the date. The tone and the full reading
 * (`title`) are the list's (`jobDueSignal`).
 */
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

/** Up to two initials of a person's name ("Tina Técnica" → "TT"). */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase()
}

// — Group by technician —

export type TechnicianLane = {
  /** The technician's user id; null groups the unassigned jobs. */
  id: string | null
  name: string
  jobs: Job[]
  /** Jobs in an open column (rascunho, execução, revisão, devolvidas). */
  open: number
}

/**
 * The board's jobs by technician (the swimlanes) with each one's open count
 * (the capacity strip: counts only, there is no capacity model). Lanes by
 * name; "Sem técnico" last.
 */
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
  // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; no toSorted in the ES2022 lib target
  return [...lanes.values()].sort((a, b) => {
    if (a.id === null) return 1
    if (b.id === null) return -1
    return a.name.localeCompare(b.name, formatLocale())
  })
}

// — Dragging past the visible columns —

/** How close to the board's left or right edge a drag starts scrolling, in px. */
const EDGE_SCROLL_ZONE = 72
/** The fastest scroll per `dragover` (fired every ~50 ms), in px. */
const EDGE_SCROLL_MAX_STEP = 28

/**
 * How far the board scrolls on one `dragover` at `clientX`: negative near the
 * left edge, positive near the right, faster the closer to the edge, 0
 * elsewhere. Native drag-and-drop does not scroll a horizontal container on
 * its own, so this is what lets a card reach a column out of view.
 */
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
