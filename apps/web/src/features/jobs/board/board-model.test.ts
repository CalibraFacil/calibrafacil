import { describe, expect, it } from 'vitest'
import type { RoleName } from '@calibra-facil/auth/access'
import { JobStatusSchema, type JobStatus } from '@calibra-facil/schemas'

import { roleCan } from '@/components/list/peek-access'
import type { Job } from '@/features/jobs/types'

import {
  approvedCountLabel,
  approvedRecently,
  BOARD_APPROVED_LIMIT,
  BOARD_COLUMN_IDS,
  BOARD_COLUMN_LIMIT,
  BOARD_COLUMNS,
  BOARD_STATUSES,
  boardColumnFor,
  boardDueLabel,
  boardMove,
  boardStatusLimit,
  cardCommand,
  edgeScrollStep,
  initialsOf,
  sortColumnJobs,
  stageAge,
  SUBMIT_PERMISSION_REFUSED,
  technicianLanes,
  type BoardColumnId,
} from './board-model'
import { validateJobsViewSearch } from './board-search'

function job(overrides: Partial<Job> = {}): Job {
  const base: Job = {
    id: 1,
    jobId: 'CAL-2026-0001',
    certificateName: null,
    status: 'DRAFT',
    dueDate: null,
    performedAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    approvedAt: null,
    customerId: 1,
    customerName: 'Cliente',
    assetId: 1,
    assetName: 'Balança',
    assetTag: 'BAL-1',
    serviceId: 1,
    serviceName: 'Calibração',
    technicianId: null,
    technicianName: null,
    isOverdue: false,
    daysUntilDue: null,
  }
  return { ...base, ...overrides }
}

const ROLES: RoleName[] = ['owner', 'admin', 'technician', 'operator', 'member']
const SUBMITTERS = new Set<RoleName>([
  'owner',
  'admin',
  'technician',
  'operator',
])

const move = (
  role: RoleName,
  from: JobStatus,
  to: BoardColumnId,
  submitAvailable = true,
) => boardMove({ from, to, can: roleCan(role), submitAvailable })

const ctx = (
  role: RoleName,
  overrides: Partial<Parameters<typeof cardCommand>[1]> = {},
) => ({
  can: roleCan(role),
  userId: 'me',
  reviewAvailable: true,
  retryAvailable: true,
  ...overrides,
})

describe('board columns', () => {
  it('lists the machine states in flow order, Emitindo holding both render states', () => {
    expect(BOARD_COLUMNS.map((column) => column.label)).toEqual([
      'Rascunho',
      'Em execução',
      'Em revisão',
      'Devolvidas',
      'Emitindo',
      'Aprovadas · 7 dias',
    ])
    expect(BOARD_STATUSES).toEqual([
      'DRAFT',
      'IN_PROGRESS',
      'REVIEW',
      'REJECTED',
      'RENDER_FAILED',
      'GENERATING_PDF',
      'APPROVED',
    ])
  })

  it('places every status in at most one column; cancelled and superseded in none', () => {
    const placed: Record<string, BoardColumnId | null> = {}
    for (const status of JobStatusSchema.options)
      placed[status] = boardColumnFor(status)
    expect(placed).toEqual({
      DRAFT: 'draft',
      IN_PROGRESS: 'in_progress',
      REVIEW: 'review',
      REJECTED: 'returned',
      GENERATING_PDF: 'issuing',
      RENDER_FAILED: 'issuing',
      APPROVED: 'approved',
      CANCELED: null,
      SUPERSEDED: null,
    })
  })

  it('pins a failed render above the renders in flight, then late work, then the nearest due date', () => {
    const sorted = sortColumnJobs('issuing', [
      job({ id: 1, jobId: 'A', status: 'GENERATING_PDF' }),
      job({ id: 2, jobId: 'B', status: 'RENDER_FAILED' }),
    ])
    expect(sorted.map((entry) => entry.jobId)).toEqual(['B', 'A'])

    const draft = sortColumnJobs('draft', [
      job({ jobId: 'no-due' }),
      job({ jobId: 'later', dueDate: '2026-12-20T00:00:00.000Z' }),
      job({
        jobId: 'late',
        dueDate: '2026-12-30T00:00:00.000Z',
        isOverdue: true,
      }),
      job({ jobId: 'sooner', dueDate: '2026-12-12T00:00:00.000Z' }),
    ])
    expect(draft.map((entry) => entry.jobId)).toEqual([
      'late',
      'sooner',
      'later',
      'no-due',
    ])
  })

  it('keeps only the approvals of the last 7 days', () => {
    const now = new Date('2026-12-10T12:00:00.000Z')
    expect(
      approvedRecently(job({ approvedAt: '2026-12-04T12:00:00.000Z' }), now),
    ).toBe(true)
    expect(
      approvedRecently(job({ approvedAt: '2026-12-02T12:00:00.000Z' }), now),
    ).toBe(false)
    expect(approvedRecently(job({ approvedAt: null }), now)).toBe(false)
  })
})

describe('legal-edge matrix (drops and menu moves)', () => {
  it('runs submit only for DRAFT/IN_PROGRESS → Em revisão, for a role that submits', () => {
    for (const role of ROLES) {
      for (const from of BOARD_STATUSES) {
        for (const to of BOARD_COLUMN_IDS) {
          const result = move(role, from, to)
          const submitEdge =
            to === 'review' && (from === 'DRAFT' || from === 'IN_PROGRESS')
          if (boardColumnFor(from) === to) {
            expect(result, `${role} ${from}→${to}`).toEqual({ kind: 'none' })
          } else if (submitEdge && SUBMITTERS.has(role)) {
            expect(result, `${role} ${from}→${to}`).toEqual({ kind: 'submit' })
          } else {
            expect(result.kind, `${role} ${from}→${to}`).toBe('refused')
          }
        }
      }
    }
  })

  it('never approves or rejects from a drop, for any role', () => {
    for (const role of ROLES) {
      expect(move(role, 'REVIEW', 'issuing')).toEqual({
        kind: 'refused',
        message:
          'Esta mudança exige Aprovar e assinar na página da calibração.',
      })
      expect(move(role, 'REVIEW', 'approved').kind).toBe('refused')
      expect(move(role, 'REVIEW', 'returned')).toEqual({
        kind: 'refused',
        message:
          'Esta mudança exige Devolver com motivo na página da calibração.',
      })
      expect(move(role, 'RENDER_FAILED', 'returned')).toEqual({
        kind: 'refused',
        message:
          'Esta mudança exige Devolver com motivo na página da calibração.',
      })
    }
  })

  it('names the command of every other machine edge, and says when there is none', () => {
    expect(move('technician', 'DRAFT', 'in_progress')).toEqual({
      kind: 'refused',
      message: 'Esta mudança exige Iniciar execução na página da calibração.',
    })
    expect(move('technician', 'REJECTED', 'review')).toEqual({
      kind: 'refused',
      message:
        'Esta mudança exige Reenviar para revisão na página da calibração.',
    })
    expect(move('admin', 'GENERATING_PDF', 'approved')).toEqual({
      kind: 'refused',
      message:
        'Esta mudança é feita pelo sistema quando o certificado termina de ser gerado.',
    })
    // Back to "Em revisão" is the system's revert of a failed dispatch, not
    // the end of a render.
    expect(move('admin', 'GENERATING_PDF', 'review')).toEqual({
      kind: 'refused',
      message:
        'Esta mudança é feita só pelo sistema, quando a emissão não consegue começar logo depois da aprovação.',
    })
    expect(move('admin', 'REVIEW', 'draft')).toEqual({
      kind: 'refused',
      message: 'Esta mudança não existe no fluxo da calibração.',
    })
  })

  it('refuses the submit edge to a role without calibration.submit, and while it cannot run here', () => {
    expect(move('member', 'IN_PROGRESS', 'review')).toEqual({
      kind: 'refused',
      message: SUBMIT_PERMISSION_REFUSED,
    })
    expect(
      boardMove({
        from: 'IN_PROGRESS',
        to: 'review',
        can: roleCan('technician'),
        submitAvailable: false,
        submitUnavailableReason: 'Sem conexão com o servidor local.',
      }),
    ).toEqual({ kind: 'refused', message: 'Sem conexão com o servidor local.' })
  })
})

describe('card command', () => {
  it('offers the bench to roles that execute', () => {
    expect(cardCommand(job({ status: 'DRAFT' }), ctx('technician'))).toEqual({
      kind: 'execute',
      label: 'Iniciar',
    })
    expect(
      cardCommand(job({ status: 'IN_PROGRESS' }), ctx('operator'))?.label,
    ).toBe('Continuar')
    expect(cardCommand(job({ status: 'REJECTED' }), ctx('admin'))?.label).toBe(
      'Corrigir',
    )
    expect(cardCommand(job({ status: 'DRAFT' }), ctx('member'))).toBeNull()
  })

  it('offers review to an approver who did not execute it, never to a technician', () => {
    expect(
      cardCommand(
        job({ status: 'REVIEW', technicianId: 'other' }),
        ctx('admin'),
      ),
    ).toEqual({
      kind: 'record',
      label: 'Revisar',
    })
    expect(
      cardCommand(job({ status: 'REVIEW', technicianId: 'me' }), ctx('admin')),
    ).toBeNull()
    expect(cardCommand(job({ status: 'REVIEW' }), ctx('technician'))).toBeNull()
  })

  it('offers the render retry to an approver', () => {
    expect(cardCommand(job({ status: 'RENDER_FAILED' }), ctx('owner'))).toEqual(
      {
        kind: 'retry_render',
        label: 'Tentar emitir de novo',
      },
    )
    expect(
      cardCommand(job({ status: 'RENDER_FAILED' }), ctx('technician')),
    ).toBeNull()
    expect(
      cardCommand(job({ status: 'GENERATING_PDF' }), ctx('owner')),
    ).toBeNull()
    expect(cardCommand(job({ status: 'APPROVED' }), ctx('owner'))).toBeNull()
  })

  it('hides the cloud-only commands while they cannot run (desktop offline)', () => {
    const offline = { reviewAvailable: false, retryAvailable: false }
    expect(
      cardCommand(
        job({ status: 'REVIEW', technicianId: 'x' }),
        ctx('admin', offline),
      ),
    ).toBeNull()
    expect(
      cardCommand(job({ status: 'RENDER_FAILED' }), ctx('admin', offline)),
    ).toBeNull()
    // The bench is local-first: still offered offline.
    expect(
      cardCommand(job({ status: 'IN_PROGRESS' }), ctx('technician', offline))
        ?.label,
    ).toBe('Continuar')
  })
})

describe('swimlanes and card facts', () => {
  it('groups by technician with open counts, unassigned last', () => {
    const lanes = technicianLanes([
      job({ status: 'DRAFT', technicianId: 'b', technicianName: 'Bruno' }),
      job({ status: 'REVIEW', technicianId: 'a', technicianName: 'Ana' }),
      job({ status: 'APPROVED', technicianId: 'a', technicianName: 'Ana' }),
      job({ status: 'IN_PROGRESS' }),
    ])
    expect(
      lanes.map((lane) => [lane.name, lane.jobs.length, lane.open]),
    ).toEqual([
      ['Ana', 2, 1],
      ['Bruno', 1, 1],
      ['Sem técnico', 1, 1],
    ])
  })

  it('reads the time since the last change and a name’s initials', () => {
    const now = new Date('2026-12-10T12:00:00.000Z')
    expect(stageAge('2026-12-10T11:59:30.000Z', now)).toBe('agora')
    expect(stageAge('2026-12-10T11:15:00.000Z', now)).toBe('há 45 min')
    expect(stageAge('2026-12-10T07:00:00.000Z', now)).toBe('há 5 h')
    expect(stageAge('2026-12-08T11:00:00.000Z', now)).toBe('há 2 d')
    expect(stageAge(null, now)).toBeNull()
    expect(initialsOf('Tina Técnica da Silva')).toBe('TS')
    expect(initialsOf('')).toBe('?')
  })
})

describe('jobs view search', () => {
  it('keeps view=board and group=technician only on the board, and the other keys', () => {
    expect(
      validateJobsViewSearch({
        view: 'board',
        group: 'technician',
        due: 'overdue',
      }),
    ).toEqual({
      view: 'board',
      group: 'technician',
      due: 'overdue',
    })
    expect(
      validateJobsViewSearch({ view: 'list', group: 'technician' }),
    ).toEqual({})
    expect(
      validateJobsViewSearch({ view: 'kanban', status: 'REVIEW' }),
    ).toEqual({
      status: 'REVIEW',
    })
  })
})

describe('board due label', () => {
  it('shortens the list reading and keeps its tone', () => {
    const due = (extra: Partial<Job>) =>
      boardDueLabel(
        job({
          status: 'IN_PROGRESS',
          dueDate: '2026-12-12T00:00:00.000Z',
          ...extra,
        }),
      )
    expect(due({ isOverdue: true, daysUntilDue: -3 })).toEqual({
      label: '3 d atraso',
      tone: 'critical',
      title: 'Atrasada há 3 dias · prazo 12/12/2026',
    })
    expect(due({ daysUntilDue: 0 })?.label).toBe('Vence hoje')
    expect(due({ daysUntilDue: 5 })).toMatchObject({
      label: 'Faltam 5 d',
      tone: 'neutral',
    })
    expect(due({ daysUntilDue: 30 })).toMatchObject({
      label: '12/12/2026',
      tone: 'neutral',
    })
    expect(boardDueLabel(job({ status: 'APPROVED', dueDate: null }))).toBeNull()
  })
})

describe('approved column read', () => {
  it('reads the approvals with the list maximum and the other statuses with 50', () => {
    expect(boardStatusLimit('APPROVED')).toBe(BOARD_APPROVED_LIMIT)
    expect(BOARD_APPROVED_LIMIT).toBe(100)
    for (const status of BOARD_STATUSES.filter((s) => s !== 'APPROVED')) {
      expect(boardStatusLimit(status)).toBe(BOARD_COLUMN_LIMIT)
    }
  })

  it('never claims an exact count from a partial read', () => {
    expect(approvedCountLabel(12, false)).toBe('12')
    expect(approvedCountLabel(12, true)).toBe('12+')
    expect(approvedCountLabel(0, true)).toBe('0+')
  })
})

describe('edge scroll while dragging', () => {
  const box = { left: 300, right: 1400 }

  it('scrolls left near the left edge and right near the right edge, faster closer in', () => {
    expect(edgeScrollStep(300, box)).toBe(-28)
    expect(edgeScrollStep(340, box)).toBeLessThan(0)
    expect(edgeScrollStep(340, box)).toBeGreaterThan(-28)
    expect(edgeScrollStep(1400, box)).toBe(28)
    expect(edgeScrollStep(1360, box)).toBeGreaterThan(0)
  })

  it('stays still away from the edges', () => {
    expect(edgeScrollStep(372, box)).toBe(0)
    expect(edgeScrollStep(850, box)).toBe(0)
    expect(edgeScrollStep(1328, box)).toBe(0)
  })
})
