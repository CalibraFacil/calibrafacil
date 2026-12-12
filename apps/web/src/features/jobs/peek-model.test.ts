import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { jobNextStep, jobPeekEvents, jobStages } from './peek-model'

const admin = roleCan('admin')
const member = roleCan('member')

const states = (status: Parameters<typeof jobStages>[0]['status']) =>
  jobStages({ status, rejectionReason: null }).map(
    (stage) => `${stage.label}:${stage.state}`,
  )

describe('job peek model', () => {
  it('draws the machine line in order with the current stage marked', () => {
    expect(states('DRAFT')).toEqual([
      'Rascunho:current',
      'Execução:todo',
      'Revisão:todo',
      'Emissão:todo',
      'Aprovada:todo',
    ])
    expect(states('REVIEW')).toEqual([
      'Rascunho:done',
      'Execução:done',
      'Revisão:current',
      'Emissão:todo',
      'Aprovada:todo',
    ])
    expect(states('APPROVED').every((stage) => stage.endsWith(':done'))).toBe(
      true,
    )
    expect(states('CANCELED')).toEqual([])
  })

  it('draws a return as a blocked execution with the reason', () => {
    const stages = jobStages({
      status: 'REJECTED',
      rejectionReason: 'Leitura 3 fora da faixa',
    })
    expect(stages[1]).toMatchObject({
      label: 'Execução',
      state: 'blocked',
      reason: 'Devolvida para correção: Leitura 3 fora da faixa',
    })
    expect(stages[2]?.state).toBe('todo')
    expect(
      jobStages({ status: 'RENDER_FAILED', rejectionReason: null })[3],
    ).toMatchObject({ label: 'Emissão', state: 'blocked' })
  })

  it('only links to the page that runs the next command', () => {
    expect(jobNextStep({ status: 'IN_PROGRESS' }, admin).action).toEqual({
      label: 'Continuar execução',
      target: 'execute',
    })
    expect(jobNextStep({ status: 'REVIEW' }, admin).action).toEqual({
      label: 'Revisar',
      target: 'record',
    })
    expect(jobNextStep({ status: 'APPROVED' }, admin).action).toBeUndefined()
  })

  it('offers no review link to a member the server bars from approving', () => {
    const blocked = {
      allowed: false as const,
      reason: 'self_approval' as const,
    }
    const allowed = { allowed: true as const }
    const next = jobNextStep(
      {
        status: 'REVIEW',
        allowedActions: {
          approve: blocked,
          reject: blocked,
          cancel: allowed,
          assign: allowed,
          amend: blocked,
          withdraw: blocked,
          retry_render: blocked,
        },
      },
      admin,
    )
    expect(next.action).toBeUndefined()
    expect(next.sentence).toContain('outro aprovador')
  })

  it('gives a member (read-only) no execution or review button, and says why', () => {
    for (const status of ['DRAFT', 'IN_PROGRESS', 'REJECTED'] as const) {
      const next = jobNextStep({ status }, member)
      expect(next.action, status).toBeUndefined()
      expect(next.blockedReason).toBe(
        'Seu papel não permite executar calibrações.',
      )
    }
    // No server verdict (the desktop): the role decides, and a member
    // cannot approve.
    expect(jobNextStep({ status: 'REVIEW' }, member).action).toBeUndefined()
    expect(
      jobNextStep({ status: 'RENDER_FAILED' }, member).action,
    ).toBeUndefined()
    // A technician executes.
    expect(
      jobNextStep({ status: 'DRAFT' }, roleCan('technician')).action,
    ).toEqual({ label: 'Iniciar execução', target: 'execute' })
  })

  it('lists the events newest first from the detail timestamps', () => {
    const events = jobPeekEvents({
      createdAt: '2026-12-01T10:00:00.000Z',
      performedAt: '2026-12-02T10:00:00.000Z',
      technicianName: 'Tina Técnica',
      rejectedAt: '2026-12-03T10:00:00.000Z',
      rejectorName: 'Ana Admin',
      rejectionReason: 'Refazer o ponto 3',
      approvedAt: null,
      approverName: null,
      supersededAt: null,
    })
    expect(events.map((event) => event.id)).toEqual([
      'rejected',
      'performed',
      'created',
    ])
    expect(events[0]).toMatchObject({
      title: 'Devolvida para correção',
      actor: 'Ana Admin',
      meta: 'Refazer o ponto 3',
    })
  })
})
